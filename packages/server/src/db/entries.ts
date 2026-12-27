import {
  Delete,
  EntryTable,
  Insert,
  Op,
  PhotoTable,
  RecordingTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { Entry, SmartClient } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { deleteStoredFiles } from "../storage.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

export const createEntrySchema = z.object({
  entry_date: calendarDate,
  name: ciphertext,
  body: ciphertext.nullable().optional(),
});

// Partial (PATCH): every field optional, but at least one must be sent.
export const updateEntrySchema = z
  .object({
    entry_date: calendarDate.optional(),
    name: ciphertext.optional(),
    body: ciphertext.nullable().optional(),
    favorite: z.boolean().optional(),
  })
  .refine(
    (body) => Object.values(body).some((value) => value !== undefined),
    "Must send at least one of entry_date, name, body, favorite",
  );

// Every entry's with a null id. A cleared answer is stored as null.
const FILLED_ENTRIES = `
  SELECT entry_id FROM prompt_response
  WHERE response IS NOT NULL
    AND ($1::uuid IS NULL OR entry_id = $1)
  UNION
  SELECT entry_id FROM recording
  WHERE $1::uuid IS NULL OR entry_id = $1
  UNION
  SELECT entry_id FROM photo
  WHERE $1::uuid IS NULL OR entry_id = $1
`;

// The entries with an answer, a recording or a photo.
const listFilledIds = async (
  client: SmartClient,
  entryId: string | null,
): Promise<Set<string>> => {
  const found = await client.query<{ entry_id: string }>(FILLED_ENTRIES, [
    entryId,
  ]);

  return new Set(found.rows.map((row) => row.entry_id));
};

// entry_date comes back as a DateTime at UTC midnight of the stored day.
const toApiEntry = (row: Entry.t, filled: Set<string>) => ({
  id: row.id,
  entry_date: row.entry_date.toISODate(),
  name: row.name,
  body: row.body,
  favorite: row.favorite,
  // An answer, a recording or a photo.
  // Not the body: the server can't tell an emptied one.
  has_content: filled.has(row.id),
});

// Explicit return types: c.json() inference drops arrays and `undefined` unions.
export const listEntries = async (): Promise<
  Array<ReturnType<typeof toApiEntry>>
> => {
  using client = await smartClient();
  const rows = await Select(...EntryTable.star)
    .from(EntryTable)
    .orderBy(EntryTable.c.created_at, "desc")
    .many(client);
  const filled = await listFilledIds(client, null);

  return rows.map((row) => toApiEntry(row, filled));
};

// entry_date is UNIQUE: a date that already has an entry returns it instead of erroring.
export const createEntry = async (
  input: z.infer<typeof createEntrySchema>,
): Promise<ReturnType<typeof toApiEntry>> => {
  using client = await smartClient();
  const entryDate = calendarDateToDateTime(input.entry_date);

  const inserted = await Insert(EntryTable)
    .values({
      entry_date: entryDate,
      name: input.name,
      body: input.body ?? null,
    })
    .onConflictDoNothing([EntryTable.c.entry_date])
    .returning(...EntryTable.star)
    .opt(client);
  if (inserted !== undefined) return toApiEntry(inserted, new Set());

  const existing = await Select(...EntryTable.star)
    .from(EntryTable)
    .where(Op.eq(EntryTable.c.entry_date, entryDate))
    .one(client);
  return toApiEntry(existing, await listFilledIds(client, existing.id));
};

/** Moving the entry onto a date another entry has is a 409. */
export const updateEntry = async (
  id: string,
  input: z.infer<typeof updateEntrySchema>,
): Promise<ReturnType<typeof toApiEntry>> => {
  using client = await smartClient();
  const entryDate =
    input.entry_date === undefined
      ? undefined
      : calendarDateToDateTime(input.entry_date);

  const row = await Update(EntryTable)
    .set({
      ...(entryDate !== undefined ? { entry_date: entryDate } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.favorite !== undefined ? { favorite: input.favorite } : {}),
    })
    .where(Op.eq(EntryTable.c.id, id))
    .returning(...EntryTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  return toApiEntry(row, await listFilledIds(client, id));
};

// FOR SHARE: uploads don't block each other, but a delete of the entry
// (FOR UPDATE) waits for them, or makes them see the row gone.
export const lockEntryShared = async (
  tx: SmartClient,
  entryId: string,
): Promise<void> => {
  const entry = await tx.query("SELECT id FROM entry WHERE id = $1 FOR SHARE", [
    entryId,
  ]);
  if (entry.rows.length === 0) throw new NotFound("No such entry");
};

/**
 * Deletes the entry with its prompt responses, recordings and photos. A stored
 * file that can't be removed stays on disk as an orphan of ciphertext no row
 * points at; the delete still succeeds.
 */
export const deleteEntry = async (id: string): Promise<void> => {
  using client = await smartClient();

  // Recordings and photos go first, in the same transaction, so their file
  // keys come from the statements that delete the rows.
  const keys = await client.tx(async (tx) => {
    // Locks the entry row: an upload that holds a share lock on it commits
    // first, so its row is deleted below; a later one gets a 404.
    await Select(EntryTable.c.id)
      .from(EntryTable)
      .where(Op.eq(EntryTable.c.id, id))
      .forUpdate()
      .opt(tx);

    const recordings = await Delete(RecordingTable)
      .where(Op.eq(RecordingTable.c.entry_id, id))
      .returning(RecordingTable.c.path)
      .many(tx);
    const photos = await Delete(PhotoTable)
      .where(Op.eq(PhotoTable.c.entry_id, id))
      .returning(PhotoTable.c.path)
      .many(tx);
    await Delete(EntryTable).where(Op.eq(EntryTable.c.id, id)).execute(tx);

    return [...recordings, ...photos].map((row) => row.path);
  });

  await deleteStoredFiles(keys);
};
