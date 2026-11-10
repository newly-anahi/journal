// One-time migration of the owner's plaintext rows to ciphertext. Run it after
// setting up in the app (it needs the app_user row), once per database:
//   yarn db:encrypt-existing            (DB_NAME picks the database)
// Values already shaped like ciphertext (`isCiphertext`) are skipped, so a rerun changes nothing.
// Every update runs in one transaction: an error rolls the whole run back.
// It ends by validating each column's `<table>_<column>_ciphertext` CHECK,
// which the migration adds NOT VALID, so afterwards every row is proven ciphertext.
import readline from "node:readline/promises";
import { Writable } from "node:stream";

import {
  deriveKeys,
  encryptText,
  isCiphertext,
  unwrapDek,
  type Dek,
} from "@journal/common";
import { settings } from "@journal/common/node";
import { AppUserTable, closePool, Select, smartClient } from "@journal/db";

type Client = Awaited<ReturnType<typeof smartClient>>;
type EncryptedTable = { table: string; columns: string[] };
type TableCount = { table: string; rows: number; values: number };
type Row = Record<string, unknown> & { id: string };

// Closed list of identifiers interpolated into SQL below; no input reaches them.
const ENCRYPTED_TABLES: EncryptedTable[] = [
  { table: "entry", columns: ["name", "body"] },
  { table: "prompt_response", columns: ["prompt_text", "response"] },
  { table: "prompt", columns: ["text"] },
  { table: "prompt_group", columns: ["name", "description"] },
  { table: "task", columns: ["text"] },
  { table: "bucket_list_item", columns: ["text"] },
  { table: "tag", columns: ["name"] },
];

// ============= Passphrase =============

// Typed input is not echoed on a terminal; piped input has nothing to hide.
const askPassphrase = async (): Promise<string> => {
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = readline.createInterface({
    input: process.stdin,
    output: muted,
    terminal: process.stdin.isTTY,
  });

  process.stdout.write("Passphrase: ");
  const passphrase = await rl.question("");
  process.stdout.write("\n");
  rl.close();

  return passphrase;
};

const unlockDek = async (passphrase: string): Promise<Dek> => {
  using client = await smartClient();
  const user = await Select(...AppUserTable.star)
    .from(AppUserTable)
    .opt(client);
  if (!user) throw new Error("No app_user row: set up in the app first");

  const keys = await deriveKeys(passphrase, user.salt);

  try {
    return await unwrapDek(user.wrapped_dek, keys.wrapKey);
  } catch {
    throw new Error("Wrong passphrase: nothing was written");
  }
};

// ============= Encrypting =============

const encryptTable = async (
  client: Client,
  dek: Dek,
  spec: EncryptedTable,
): Promise<TableCount> => {
  const columnList = spec.columns.join(", ");
  const result = await client.query<Row>(
    `SELECT id, ${columnList} FROM ${spec.table}`,
  );

  let values = 0;

  for (const row of result.rows) {
    const changes: Record<string, string> = {};

    for (const column of spec.columns) {
      const value = row[column];
      if (typeof value !== "string" || isCiphertext(value)) continue;

      changes[column] = await encryptText(dek, value);
    }

    const changed = Object.keys(changes);
    if (changed.length === 0) continue;

    const assignments = changed.map((column, i) => `${column} = $${i + 1}`);
    const params = [...Object.values(changes), row.id];
    await client.query(
      `UPDATE ${spec.table} SET ${assignments.join(", ")} WHERE id = $${params.length}`,
      params,
    );

    values += changed.length;
  }

  return { table: spec.table, rows: result.rows.length, values };
};

const validateChecks = async (client: Client): Promise<void> => {
  for (const spec of ENCRYPTED_TABLES) {
    for (const column of spec.columns) {
      await client.query(
        `ALTER TABLE ${spec.table} VALIDATE CONSTRAINT ${spec.table}_${column}_ciphertext`,
      );
    }
  }
};

// ============= Run =============

// A refused connection is an AggregateError (one per address tried) with an
// empty message, so name the inner errors instead.
const describeError = (error: unknown): string => {
  if (error instanceof AggregateError) {
    const inner = error.errors.map((e) => describeError(e));
    return `${error.name}: ${inner.join("; ")}`;
  }
  if (error instanceof Error) {
    const code = (error as { code?: string }).code;
    return error.message === "" ? (code ?? error.name) : error.message;
  }

  return String(error);
};

const main = async (): Promise<void> => {
  console.log(`Database: ${settings.db.database}`);

  const passphrase = await askPassphrase();
  const dek = await unlockDek(passphrase);

  using client = await smartClient();

  const counts = await client.tx(async (tx) => {
    const results: TableCount[] = [];

    for (const spec of ENCRYPTED_TABLES) {
      results.push(await encryptTable(tx, dek, spec));
    }

    await validateChecks(tx);

    return results;
  });

  for (const { table, rows, values } of counts) {
    console.log(`${table}: ${rows} rows, ${values} values encrypted`);
  }
};

try {
  await main();
} catch (error) {
  console.error(describeError(error));
  process.exitCode = 1;
} finally {
  await closePool();
}
