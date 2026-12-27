import { randomUUID } from "node:crypto";

import {
  Delete,
  Insert,
  Op,
  RecordingTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { Recording, SmartClient } from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { Conflict, NotFound } from "../errors.js";
import { storage } from "../storage.js";

// Form fields arrive as strings, so `duration_ms` stays one here and
// `createRecording` converts it. Nine digits fit the integer column.
export const uploadRecordingSchema = z.object({
  // The client's own, so a clip sent again is the same recording.
  id: z.uuid(),
  recorded_at: z.iso.datetime(),
  audio: z.instanceof(File, { message: "Must be an uploaded file" }),
  mime_type: z
    .string()
    .max(100)
    .regex(
      /^audio\/[a-z0-9.+-]+(;[ a-z0-9=.,+-]+)?$/i,
      "Must be an audio mime type",
    ),
  duration_ms: z.string().regex(/^\d{1,9}$/, "Must be whole milliseconds"),
  // Absent = a recording of the entry's journal body.
  prompt_response_id: z.uuid().optional(),
});

// The text of what was said, or null to remove it.
export const updateRecordingSchema = z.object({
  transcript: ciphertext.nullable(),
});

// `path` is the storage key, which stays server-side. JSON sends created_at
// as a string, so convert it for the inferred client type to match.
const toApiRecording = (row: Recording.t) => ({
  id: row.id,
  entry_id: row.entry_id,
  mime_type: row.mime_type,
  duration_ms: row.duration_ms,
  created_at: row.created_at.toISO(),
  prompt_response_id: row.prompt_response_id,
  transcript: row.transcript,
});

export const listRecordingsForEntry = async (
  entryId: string,
): Promise<Array<ReturnType<typeof toApiRecording>>> => {
  using client = await smartClient();
  const rows = await Select(...RecordingTable.star)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.entry_id, entryId))
    .orderBy(RecordingTable.c.created_at, "asc")
    .orderBy(RecordingTable.c.id, "asc")
    .many(client);
  return rows.map(toApiRecording);
};

/** Every recording that has a text, across entries. */
export const listTranscripts = async (): Promise<
  Array<{
    id: string;
    entry_id: string;
    prompt_response_id: string | null;
    transcript: string;
  }>
> => {
  using client = await smartClient();
  const rows = await Select(
    RecordingTable.c.id,
    RecordingTable.c.entry_id,
    RecordingTable.c.prompt_response_id,
    RecordingTable.c.transcript,
  )
    .from(RecordingTable)
    .where(Op.isNotNull(RecordingTable.c.transcript))
    .orderBy(RecordingTable.c.created_at, "asc")
    .orderBy(RecordingTable.c.id, "asc")
    .many(client);
  // Queried not null.
  return rows.map((row) => ({ ...row, transcript: row.transcript! }));
};

// FOR SHARE: uploads don't block each other, but a delete of the entry or
// response (FOR UPDATE) waits for them, or makes them see the row gone.
const lockParentsShared = async (
  tx: SmartClient,
  entryId: string,
  promptResponseId: string | undefined,
): Promise<void> => {
  const entry = await tx.query("SELECT id FROM entry WHERE id = $1 FOR SHARE", [
    entryId,
  ]);
  if (entry.rows.length === 0) throw new NotFound("No such entry");
  if (promptResponseId === undefined) return;

  const response = await tx.query(
    "SELECT id FROM prompt_response WHERE id = $1 FOR SHARE",
    [promptResponseId],
  );
  if (response.rows.length === 0) throw new NotFound("No such prompt response");
};

/**
 * A missing entry, or a `prompt_response_id` that isn't a prompt of this entry,
 * is a 404. An `id` already stored for the same entry and prompt returns that
 * recording as it is; for another, it's a 409.
 */
export const createRecording = async (
  entryId: string,
  input: z.infer<typeof uploadRecordingSchema>,
): Promise<ReturnType<typeof toApiRecording>> => {
  using client = await smartClient();

  const promptResponseId = input.prompt_response_id ?? null;
  const recordedAt = DateTime.fromISO(input.recorded_at, { zone: "utc" });

  const key = randomUUID();
  const bytes = new Uint8Array(await input.audio.arrayBuffer());

  try {
    // Inside: a half-written file is removed too.
    await storage.put(key, bytes);

    const row = await client.tx(async (tx) => {
      await lockParentsShared(tx, entryId, input.prompt_response_id);

      // The insert decides: a send still committing makes this one wait.
      const inserted = await Insert(RecordingTable)
        .values({
          id: input.id,
          entry_id: entryId,
          prompt_response_id: promptResponseId,
          path: key,
          mime_type: input.mime_type,
          duration_ms: Number(input.duration_ms),
          transcript: null,
          created_at: recordedAt,
        })
        .onConflictDoNothing([RecordingTable.c.id])
        .returning(...RecordingTable.star)
        .opt(tx);
      if (inserted !== undefined) return inserted;

      const stored = await Select(...RecordingTable.star)
        .from(RecordingTable)
        .where(Op.eq(RecordingTable.c.id, input.id))
        .one(tx);
      const isRepeat =
        stored.entry_id === entryId &&
        stored.prompt_response_id === promptResponseId;
      if (!isRepeat) throw new Conflict("Another recording has this id");

      return stored;
    });
    // A repeat: the stored row keeps its first file.
    if (row.path !== key) await deleteStoredFiles([key]);

    return toApiRecording(row);
  } catch (error) {
    await deleteStoredFiles([key]);
    throw error;
  }
};

export const updateRecording = async (
  id: string,
  input: z.infer<typeof updateRecordingSchema>,
): Promise<ReturnType<typeof toApiRecording>> => {
  using client = await smartClient();
  const row = await Update(RecordingTable)
    .set({ transcript: input.transcript })
    .where(Op.eq(RecordingTable.c.id, id))
    .returning(...RecordingTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  return toApiRecording(row);
};

/** A missing row, or a row whose file is missing, is a 404. */
export const getRecordingAudio = async (id: string): Promise<Uint8Array> => {
  using client = await smartClient();
  const row = await Select(RecordingTable.c.path)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.id, id))
    .opt(client);
  if (row === undefined) throw new NotFound();

  const bytes = await storage.get(row.path);
  if (bytes === undefined) throw new NotFound();

  return bytes;
};

/**
 * Deletes the row, then its file. A file that can't be removed stays on disk
 * as an orphan of ciphertext no row points at; the delete still succeeds.
 */
export const deleteRecording = async (id: string): Promise<void> => {
  using client = await smartClient();
  const rows = await Delete(RecordingTable)
    .where(Op.eq(RecordingTable.c.id, id))
    .returning(RecordingTable.c.path)
    .many(client);

  await deleteStoredFiles(rows.map((row) => row.path));
};

/** Removes each file, logging the ones that fail: the caller's delete never fails over a file. */
export const deleteStoredFiles = async (keys: string[]): Promise<void> => {
  const removals = keys.map((key) => storage.delete(key));
  const results = await Promise.allSettled(removals);

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(`Orphaned recording file ${keys.at(index)}`, result.reason);
    }
  });
};
