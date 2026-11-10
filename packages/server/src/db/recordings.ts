import { randomUUID } from "node:crypto";

import {
  Delete,
  EntryTable,
  Insert,
  Op,
  RecordingTable,
  Select,
  smartClient,
} from "@journal/db";
import { z } from "zod";

import { storage } from "../storage.js";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const idParamSchema = z.object({ id: z.uuid() });

// Form fields arrive as strings, so `duration_ms` stays one here and
// `createRecording` converts it. Nine digits fit the integer column.
export const uploadRecordingSchema = z.object({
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

type UploadRecording = z.infer<typeof uploadRecordingSchema>;

// `path` is the storage key, which stays server-side. pg returns a bigint
// column as a string at runtime, so `size_bytes` is converted explicitly.
const toApiRecording = (row: {
  id: string;
  entry_id: string;
  mime_type: string;
  duration_ms: number;
  size_bytes: number;
  created_at: Date;
  prompt_response_id: string | null;
}) => ({
  id: row.id,
  entry_id: row.entry_id,
  mime_type: row.mime_type,
  duration_ms: row.duration_ms,
  size_bytes: Number(row.size_bytes),
  created_at: row.created_at.toISOString(),
  prompt_response_id: row.prompt_response_id,
});

export const listRecordingsForEntry = async (
  entryId: string,
): Promise<Array<ReturnType<typeof toApiRecording>>> => {
  using client = await smartClient();
  const rows = await Select(...RecordingTable.star)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.entry_id, entryId))
    .orderBy(RecordingTable.c.created_at, "asc")
    .many(client);
  return rows.map(toApiRecording);
};

// Postgres' foreign_key_violation. Here it means the composite key found no
// prompt_response with this id on this entry.
const FOREIGN_KEY_VIOLATION = "23503";

const isForeignKeyViolation = (error: unknown): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === FOREIGN_KEY_VIOLATION
  );
};

/**
 * Resolves to "entry-not-found" when the entry doesn't exist, and to
 * "prompt-response-not-found" when `prompt_response_id` isn't a prompt of this entry.
 */
export const createRecording = async (
  entryId: string,
  input: UploadRecording,
): Promise<
  | ReturnType<typeof toApiRecording>
  | "entry-not-found"
  | "prompt-response-not-found"
> => {
  using client = await smartClient();
  const entry = await Select(EntryTable.c.id)
    .from(EntryTable)
    .where(Op.eq(EntryTable.c.id, entryId))
    .opt(client);
  if (!entry) return "entry-not-found";

  const key = randomUUID();
  const bytes = new Uint8Array(await input.audio.arrayBuffer());
  await storage.put(key, bytes);

  try {
    const row = await Insert(RecordingTable)
      .values({
        entry_id: entryId,
        prompt_response_id: input.prompt_response_id ?? null,
        path: key,
        mime_type: input.mime_type,
        duration_ms: Number(input.duration_ms),
        size_bytes: bytes.length,
      })
      .returning(...RecordingTable.star)
      .one(client);
    return toApiRecording(row);
  } catch (error) {
    await storage.delete(key);
    if (isForeignKeyViolation(error)) return "prompt-response-not-found";
    throw error;
  }
};

/** Resolves to undefined when the row or its file is missing. */
export const getRecordingAudio = async (
  id: string,
): Promise<Uint8Array | undefined> => {
  using client = await smartClient();
  const row = await Select(RecordingTable.c.path)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.id, id))
    .opt(client);
  if (!row) return undefined;

  return storage.get(row.path);
};

export const deleteRecording = async (id: string): Promise<void> => {
  using client = await smartClient();
  const row = await Select(RecordingTable.c.path)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.id, id))
    .opt(client);
  if (!row) return;

  // Row first, file second: a crash between them leaves an unreachable
  // orphan file, never a row pointing at nothing.
  await Delete(RecordingTable)
    .where(Op.eq(RecordingTable.c.id, id))
    .execute(client);
  await storage.delete(row.path);
};

/** The storage keys of an entry's recordings, read before the entry's cascade removes the rows. */
export const listRecordingKeysForEntry = async (
  entryId: string,
): Promise<string[]> => {
  using client = await smartClient();
  const rows = await Select(RecordingTable.c.path)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.entry_id, entryId))
    .many(client);
  return rows.map((row) => row.path);
};

/** The storage keys of a prompt response's recordings, read before the response's cascade removes the rows. */
export const listRecordingKeysForPromptResponse = async (
  promptResponseId: string,
): Promise<string[]> => {
  using client = await smartClient();
  const rows = await Select(RecordingTable.c.path)
    .from(RecordingTable)
    .where(Op.eq(RecordingTable.c.prompt_response_id, promptResponseId))
    .many(client);
  return rows.map((row) => row.path);
};

export const deleteStoredFiles = async (keys: string[]): Promise<void> => {
  await Promise.all(keys.map((key) => storage.delete(key)));
};
