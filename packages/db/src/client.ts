import { settings } from "@journal/common/node";
import { PiquedUpgradeControl, SmartClient } from "@piqued/client";
import { DateTime, Settings } from "luxon";
import pg from "pg";

const DATE_OID = 1082;
const TIME_OID = 1083;
const TIMESTAMP_OID = 1114;
const TIMESTAMPTZ_OID = 1184;
const TEXT_ARRAY_OID = 1009;
const DATE_ARRAY_OID = 1182;

const upgradesDir = new URL("../upgrades", import.meta.url).pathname;

// `pg` names no array OID in its type.
type TypeOid = Parameters<typeof pg.types.getTypeParser>[0];

type UpgradeOptions = { allowDowngrade?: boolean };

// An invalid DateTime throws instead of passing through, so every DateTime in
// the server's program is typed (and is) valid.
declare module "luxon" {
  interface TSSettings {
    throwOnInvalid: true;
  }
}
Settings.throwOnInvalid = true;

const fromPostgresDate = (value: string): DateTime => {
  return DateTime.fromSQL(value, { zone: "utc" });
};

// Every date, time, timestamp and timestamptz column reads as a UTC DateTime. A
// `date` is UTC midnight of its day, so the process timezone never shifts it.
// piqued's patched parser (.yarn/patches) does the same for composite and
// array values, and serializes a DateTime parameter as its ISO string.
pg.types.setTypeParser(DATE_OID, fromPostgresDate);
pg.types.setTypeParser(TIME_OID, fromPostgresDate);
pg.types.setTypeParser(TIMESTAMP_OID, fromPostgresDate);
pg.types.setTypeParser(TIMESTAMPTZ_OID, fromPostgresDate);

// A date array is split as a text one, so no element becomes a `Date`.
const splitArray = pg.types.getTypeParser(TEXT_ARRAY_OID as TypeOid);
pg.types.setTypeParser(DATE_ARRAY_OID as TypeOid, (value: string) => {
  return (splitArray(value) as string[]).map(fromPostgresDate);
});

const pool = new pg.Pool({
  host: settings.db.host,
  port: settings.db.port,
  user: settings.db.user,
  password: settings.db.password,
  database: settings.db.database,
});

export const smartClient = async (): Promise<SmartClient> => {
  const client = await pool.connect();
  return new SmartClient(client);
};

/** Closes every pooled connection, so a script's process can exit. */
export const closePool = async (): Promise<void> => {
  await pool.end();
};

/**
 * Upgrades to `version` (the latest if omitted). Throws when piqued refuses
 * (a downgrade without `allowDowngrade`) or `version` isn't in the graph.
 */
export const upgrade = async (
  version?: string,
  options: UpgradeOptions = {},
): Promise<void> => {
  using client = await smartClient();
  const upgradeControl = await PiquedUpgradeControl.fromDir(upgradesDir);
  const done = await upgradeControl.upgradeToVersion(client, version, {
    preventDowngrade: !options.allowDowngrade,
  });
  if (!done) throw new Error("Upgrade refused: see the message above");

  // piqued logs an unknown version and returns true without changing anything.
  if (version === undefined) return;

  const row = await client.q1<{ head: string | null }>`
    SELECT head FROM _piqued_head WHERE index_key = 1
  `;
  if (row.head !== version) {
    throw new Error(`Database head is ${row.head}, not ${version}`);
  }
};
