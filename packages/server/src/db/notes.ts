import {
  Delete,
  Insert,
  NoteTable,
  Op,
  Select,
  smartClient,
} from "@journal/db";
import type { Note } from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";

export const saveNoteSchema = z.object({
  text: ciphertext,
});

const toApiNote = (row: Note.t) => ({
  id: row.id,
  text: row.text,
  updated_at: row.updated_at.toISO(),
});

/** Every note, the last saved first. */
export const listNotes = async (): Promise<
  Array<ReturnType<typeof toApiNote>>
> => {
  using client = await smartClient();
  const rows = await Select(...NoteTable.star)
    .from(NoteTable)
    .orderBy(NoteTable.c.updated_at, "desc")
    .orderBy(NoteTable.c.id, "asc")
    .many(client);

  return rows.map(toApiNote);
};

/** Creates the note, or replaces the text of the one with this id. */
export const saveNote = async (
  id: string,
  input: z.infer<typeof saveNoteSchema>,
): Promise<ReturnType<typeof toApiNote>> => {
  using client = await smartClient();
  const fields = { text: input.text, updated_at: DateTime.utc() };

  const row = await Insert(NoteTable)
    .values({ id, ...fields })
    .onConflictDoUpdate([NoteTable.c.id], fields)
    .returning(...NoteTable.star)
    .one(client);

  return toApiNote(row);
};

export const deleteNote = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(NoteTable).where(Op.eq(NoteTable.c.id, id)).execute(client);
};
