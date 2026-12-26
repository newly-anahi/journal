import {
  Delete,
  Insert,
  LessonTable,
  Op,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { Lesson } from "@journal/db";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";

// `id` is the client's own, so a create can be sent again.
export const createLessonSchema = z.object({
  id: z.uuid().optional(),
  text: ciphertext,
});

export const updateLessonSchema = z.object({
  text: ciphertext,
});

const toApiLesson = (row: Lesson.t) => ({
  id: row.id,
  text: row.text,
  created_at: row.created_at.toISO(),
});

export const listLessons = async (): Promise<
  Array<ReturnType<typeof toApiLesson>>
> => {
  using client = await smartClient();
  const rows = await Select(...LessonTable.star)
    .from(LessonTable)
    .orderBy(LessonTable.c.created_at, "desc")
    .many(client);

  return rows.map(toApiLesson);
};

/** Creates the lesson, or replaces the text of the one with its id. */
export const createLesson = async (
  input: z.infer<typeof createLessonSchema>,
): Promise<ReturnType<typeof toApiLesson>> => {
  using client = await smartClient();
  const id = input.id ?? randomUUID();
  const fields = { text: input.text };

  const row = await Insert(LessonTable)
    .values({ id, ...fields })
    .onConflictDoUpdate([LessonTable.c.id], fields)
    .returning(...LessonTable.star)
    .one(client);

  return toApiLesson(row);
};

export const updateLesson = async (
  id: string,
  input: z.infer<typeof updateLessonSchema>,
): Promise<ReturnType<typeof toApiLesson>> => {
  using client = await smartClient();
  const row = await Update(LessonTable)
    .set({ text: input.text })
    .where(Op.eq(LessonTable.c.id, id))
    .returning(...LessonTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  return toApiLesson(row);
};

export const deleteLesson = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(LessonTable).where(Op.eq(LessonTable.c.id, id)).execute(client);
};
