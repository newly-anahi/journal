import {
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
  TaskTable,
  Update,
} from "@journal/db";
import type { Task } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

export const createTaskSchema = z.object({
  text: ciphertext,
});

// Partial (PATCH): a field left out stays as it is. `done_date` is the day
// the task was done, or null to mark it not done.
export const updateTaskSchema = z
  .object({
    text: ciphertext.optional(),
    done_date: calendarDate.nullable().optional(),
  })
  .refine(
    (body) => body.text !== undefined || body.done_date !== undefined,
    "Must send at least one of text, done_date",
  );

// done_date is a plain YYYY-MM-DD, not a full ISO instant, like entry.entry_date.
const toApiTask = (row: Task.t) => ({
  id: row.id,
  text: row.text,
  done_date: row.done_date === null ? null : row.done_date.toISODate(),
});

// Not done first, oldest first; then done, newest first.
export const listTasks = async (): Promise<
  Array<ReturnType<typeof toApiTask>>
> => {
  using client = await smartClient();
  const notDone = await Select(...TaskTable.star)
    .from(TaskTable)
    .where(Op.isNull(TaskTable.c.done_date))
    .orderBy(TaskTable.c.created_at, "asc")
    .many(client);
  const done = await Select(...TaskTable.star)
    .from(TaskTable)
    .where(Op.isNotNull(TaskTable.c.done_date))
    .orderBy(TaskTable.c.done_date, "desc")
    .many(client);
  return [...notDone, ...done].map(toApiTask);
};

export const createTask = async (
  input: z.infer<typeof createTaskSchema>,
): Promise<ReturnType<typeof toApiTask>> => {
  using client = await smartClient();
  const row = await Insert(TaskTable)
    .values({ text: input.text, done_date: null })
    .returning(...TaskTable.star)
    .one(client);
  return toApiTask(row);
};

export const updateTask = async (
  id: string,
  input: z.infer<typeof updateTaskSchema>,
): Promise<ReturnType<typeof toApiTask>> => {
  using client = await smartClient();
  const doneDate =
    input.done_date === null || input.done_date === undefined
      ? input.done_date
      : calendarDateToDateTime(input.done_date);

  const row = await Update(TaskTable)
    .set({
      ...(input.text !== undefined ? { text: input.text } : {}),
      ...(doneDate !== undefined ? { done_date: doneDate } : {}),
    })
    .where(Op.eq(TaskTable.c.id, id))
    .returning(...TaskTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  return toApiTask(row);
};

export const deleteTask = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(TaskTable).where(Op.eq(TaskTable.c.id, id)).execute(client);
};
