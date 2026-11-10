import {
  Delete,
  EntryTable,
  Insert,
  Op,
  PromptResponseTable,
  PromptTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { deleteStoredFiles, listRecordingKeysForEntry } from "./recordings.js";

export const addPromptGroupSchema = z.object({
  group_id: z.uuid(),
});

type AddPromptGroup = z.infer<typeof addPromptGroupSchema>;

export const addPromptResponseSchema = z.object({
  prompt_text: ciphertext,
});

type AddPromptResponse = z.infer<typeof addPromptResponseSchema>;

// See toApiEntry below -- created_at needs an explicit ISO-string
// conversion so the inferred client type matches what's actually sent.
const toApiPromptResponse = (row: {
  id: string;
  entry_id: string;
  prompt_text: string;
  response: string | null;
  created_at: Date;
}) => ({
  id: row.id,
  entry_id: row.entry_id,
  prompt_text: row.prompt_text,
  response: row.response,
  created_at: row.created_at.toISOString(),
});

export const createEntrySchema = z.object({
  entry_date: z.iso.date(),
  name: ciphertext,
  body: ciphertext.nullable().optional(),
});

type CreateEntry = z.infer<typeof createEntrySchema>;

// Full replace (PUT), not partial (PATCH) — all fields always required, no
// per-field optionality to track.
export const updateEntrySchema = z.object({
  entry_date: z.iso.date(),
  name: ciphertext,
  body: ciphertext.nullable(),
});

type UpdateEntry = z.infer<typeof updateEntrySchema>;

// entry_date comes back from pg as a JS Date anchored at UTC midnight for the
// stored calendar date (see PLAN.md's Date/time typing convention) -- treat it
// as UTC, never local time, or display can shift a day in non-UTC timezones.
// No explicit return type here -- let it flow structurally rather than naming
// an "Entry" type that would just duplicate piqued's generated Entry.t.
const toApiEntry = (row: {
  id: string;
  entry_date: Date;
  name: string;
  body: string | null;
  created_at: Date;
}) => ({
  id: row.id,
  entry_date: DateTime.fromJSDate(row.entry_date, { zone: "utc" }).toISODate()!,
  name: row.name,
  body: row.body,
  created_at: row.created_at.toISOString(),
});

export const toDbDate = (isoDate: string): Date =>
  DateTime.fromISO(isoDate, { zone: "utc" }).toJSDate();

// Explicit ReturnType annotations below: Hono's c.json() type inference
// doesn't reliably flow through a .map()'d array or a conditional/branching
// return (undefined | value) the way it does for a single, unconditionally-
// returned inferred object (createEntry doesn't need one) -- derived from
// toApiEntry, not a hand-duplicated shape.
export const getAllEntries = async (): Promise<
  Array<ReturnType<typeof toApiEntry>>
> => {
  using client = await smartClient();
  const rows = await Select(...EntryTable.star)
    .from(EntryTable)
    .orderBy(EntryTable.c.created_at, "desc")
    .many(client);
  return rows.map(toApiEntry);
};

// One entry per day (entry_date has a UNIQUE constraint) -- creating on a
// date that already has one just hands back the existing entry instead of
// erroring, friendlier than making the caller go find it themselves.
export const createEntry = async (
  input: CreateEntry,
): Promise<{ entry: ReturnType<typeof toApiEntry>; created: boolean }> => {
  using client = await smartClient();
  const existing = await Select(...EntryTable.star)
    .from(EntryTable)
    .where(Op.eq(EntryTable.c.entry_date, toDbDate(input.entry_date)))
    .opt(client);
  if (existing) return { entry: toApiEntry(existing), created: false };

  const row = await Insert(EntryTable)
    .values({
      entry_date: toDbDate(input.entry_date),
      name: input.name,
      body: input.body ?? null,
    })
    .returning(...EntryTable.star)
    .one(client);
  return { entry: toApiEntry(row), created: true };
};

export const updateEntry = async (
  id: string,
  input: UpdateEntry,
): Promise<ReturnType<typeof toApiEntry> | undefined> => {
  using client = await smartClient();
  const row = await Update(EntryTable)
    .set({
      entry_date: toDbDate(input.entry_date),
      name: input.name,
      body: input.body,
    })
    .where(Op.eq(EntryTable.c.id, id))
    .returning(...EntryTable.star)
    .opt(client);
  return row ? toApiEntry(row) : undefined;
};

export const deleteEntry = async (id: string): Promise<void> => {
  // The recording rows cascade away with the entry, so their file keys are
  // read first. A crash between the delete and the file removal leaves
  // orphan files nothing points at: harmless, so no cleanup job.
  const keys = await listRecordingKeysForEntry(id);

  using client = await smartClient();
  await Delete(EntryTable).where(Op.eq(EntryTable.c.id, id)).execute(client);

  await deleteStoredFiles(keys);
};

// One prompt_response row per non-archived prompt currently in the group,
// snapshotting prompt_text at attach-time -- see PLAN.md's snapshot-not-
// reference decision. No transaction wrapper: sequential inserts on one
// smartClient session, consistent with the rest of this codebase (no
// transaction helper exists) and the single-user/low-stakes context.
export const addPromptGroupToEntry = async (
  entryId: string,
  input: AddPromptGroup,
): Promise<Array<ReturnType<typeof toApiPromptResponse>>> => {
  using client = await smartClient();
  const prompts = await Select(...PromptTable.star)
    .from(PromptTable)
    .where(
      Op.and(
        Op.eq(PromptTable.c.group_id, input.group_id),
        Op.eq(PromptTable.c.archived, false),
      ),
    )
    .orderBy(PromptTable.c.position, "asc")
    .many(client);

  const created = [];
  for (const prompt of prompts) {
    const row = await Insert(PromptResponseTable)
      .values({ entry_id: entryId, prompt_text: prompt.text, response: null })
      .returning(...PromptResponseTable.star)
      .one(client);
    created.push(row);
  }
  return created.map(toApiPromptResponse);
};

// A one-off prompt typed directly onto this entry, independent of any
// prompt/prompt_group -- same free-text prompt_response row, just not
// sourced from the prompt bank.
export const addPromptToEntry = async (
  entryId: string,
  input: AddPromptResponse,
) => {
  using client = await smartClient();
  const row = await Insert(PromptResponseTable)
    .values({
      entry_id: entryId,
      prompt_text: input.prompt_text,
      response: null,
    })
    .returning(...PromptResponseTable.star)
    .one(client);
  return toApiPromptResponse(row);
};
