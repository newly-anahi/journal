import {
  Delete,
  Insert,
  NoteTable,
  Op,
  RecordingTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { Note, SmartClient } from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { deleteStoredFiles } from "../storage.js";

export const saveNoteSchema = z.object({
  text: ciphertext,
  // Only the client can tell that the text is blank.
  blank: z.boolean().optional(),
});

const toApiNote = (row: Note.t, hasRecording: boolean) => ({
  id: row.id,
  text: row.text,
  updated_at: row.updated_at.toISO(),
  has_recording: hasRecording,
});

// Every note's with a null id.
const listRecordedIds = async (
  client: SmartClient,
  noteId: string | null,
): Promise<Set<string>> => {
  const found = await client.query<{ note_id: string }>(
    `SELECT DISTINCT note_id
     FROM recording
     WHERE note_id IS NOT NULL
       AND ($1::uuid IS NULL OR note_id = $1)`,
    [noteId],
  );

  return new Set(found.rows.map((row) => row.note_id));
};

/** Every note, the last changed first. */
export const listNotes = async (): Promise<
  Array<ReturnType<typeof toApiNote>>
> => {
  using client = await smartClient();
  const rows = await Select(...NoteTable.star)
    .from(NoteTable)
    .orderBy(NoteTable.c.updated_at, "desc")
    .orderBy(NoteTable.c.id, "asc")
    .many(client);
  const recorded = await listRecordedIds(client, null);

  return rows.map((row) => toApiNote(row, recorded.has(row.id)));
};

/**
 * Creates the note, or replaces the text of the one with this id. A `blank` one
 * with no recording is deleted instead, and none is made: null.
 */
export const saveNote = async (
  id: string,
  input: z.infer<typeof saveNoteSchema>,
): Promise<ReturnType<typeof toApiNote> | null> => {
  using client = await smartClient();
  const fields = { text: input.text, updated_at: DateTime.utc() };

  return await client.tx(async (tx) => {
    if (input.blank === true) {
      // Locked: an upload commits first, or makes the note anew after.
      const stored = await Select(NoteTable.c.id)
        .from(NoteTable)
        .where(Op.eq(NoteTable.c.id, id))
        .forUpdate()
        .opt(tx);
      if (stored === undefined) return null;

      const recorded = await listRecordedIds(tx, id);
      if (!recorded.has(id)) {
        await Delete(NoteTable).where(Op.eq(NoteTable.c.id, id)).execute(tx);
        return null;
      }
    }

    const row = await Insert(NoteTable)
      .values({ id, ...fields })
      .onConflictDoUpdate([NoteTable.c.id], fields)
      .returning(...NoteTable.star)
      .one(tx);
    const recorded = await listRecordedIds(tx, id);

    return toApiNote(row, recorded.has(id));
  });
};

// A stored note is left as it is.
const assertNote = async (
  client: SmartClient,
  id: string,
  text: string,
): Promise<void> => {
  await Insert(NoteTable)
    .values({ id, text, updated_at: DateTime.utc() })
    .onConflictDoNothing([NoteTable.c.id])
    .returning(NoteTable.c.id)
    .opt(client);
};

// FOR SHARE: a delete of the note (FOR UPDATE) waits for the upload.
const lockNoteShared = async (
  tx: SmartClient,
  id: string,
): Promise<boolean> => {
  const note = await tx.query("SELECT id FROM note WHERE id = $1 FOR SHARE", [
    id,
  ]);
  return note.rows.length > 0;
};

/** Locks the note for an upload, made with `text` if it's missing. */
export const assertNoteShared = async (
  tx: SmartClient,
  id: string,
  text: string,
): Promise<void> => {
  await assertNote(tx, id, text);
  if (await lockNoteShared(tx, id)) return;

  // Deleted while the lock was waited for.
  await assertNote(tx, id, text);
  if (!(await lockNoteShared(tx, id))) throw new NotFound("No such note");
};

/** Marks the note changed now. */
export const touchNote = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Update(NoteTable)
    .set({ updated_at: DateTime.utc() })
    .where(Op.eq(NoteTable.c.id, id))
    .execute(client);
};

/**
 * Deletes the note with its recordings. A stored file that can't be removed
 * stays on disk, and the delete still succeeds.
 */
export const deleteNote = async (id: string): Promise<void> => {
  using client = await smartClient();

  const keys = await client.tx(async (tx) => {
    await Select(NoteTable.c.id)
      .from(NoteTable)
      .where(Op.eq(NoteTable.c.id, id))
      .forUpdate()
      .opt(tx);

    // First, so their file keys come from the statement that deletes them.
    const recordings = await Delete(RecordingTable)
      .where(Op.eq(RecordingTable.c.note_id, id))
      .returning(RecordingTable.c.path)
      .many(tx);
    await Delete(NoteTable).where(Op.eq(NoteTable.c.id, id)).execute(tx);

    return recordings.map((row) => row.path);
  });

  await deleteStoredFiles(keys);
};
