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
import type { DateTime } from "luxon";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

// `id` is the client's own, so a create can be sent again.
export const createTaskSchema = z.object({
  id: z.uuid().optional(),
  text: ciphertext,
  planned_date: calendarDate.nullable().optional(),
  description: ciphertext.nullable().optional(),
  location: ciphertext.nullable().optional(),
  checklist: ciphertext.nullable().optional(),
});

// Partial (PATCH): a field left out stays as it is. `done_date` is the day
// the task was done, or null to mark it not done. `planned_date` is the day
// picked for it, or null for any time. `description`, `location` and
// `checklist` are null for none.
export const updateTaskSchema = z
  .object({
    text: ciphertext.optional(),
    done_date: calendarDate.nullable().optional(),
    planned_date: calendarDate.nullable().optional(),
    description: ciphertext.nullable().optional(),
    location: ciphertext.nullable().optional(),
    checklist: ciphertext.nullable().optional(),
  })
  .refine(
    (body) => Object.values(body).some((value) => value !== undefined),
    "Must send at least one of text, done_date, planned_date, description, location, checklist",
  );

// Undefined (left out) and null (cleared) pass through.
const toDateColumn = (
  date: string | null | undefined,
): DateTime | null | undefined => {
  return date == null ? date : calendarDateToDateTime(date);
};

// The dates are plain YYYY-MM-DD, not full ISO instants, like entry.entry_date.
const toApiTask = (row: Task.t) => ({
  id: row.id,
  text: row.text,
  done_date: row.done_date === null ? null : row.done_date.toISODate(),
  planned_date: row.planned_date === null ? null : row.planned_date.toISODate(),
  description: row.description,
  location: row.location,
  checklist: row.checklist,
  created_at: row.created_at.toISO(),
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

/** Creates the task, or replaces these fields on the one with its id. */
export const createTask = async (
  input: z.infer<typeof createTaskSchema>,
): Promise<ReturnType<typeof toApiTask>> => {
  using client = await smartClient();
  const id = input.id ?? randomUUID();
  const fields = {
    text: input.text,
    planned_date: toDateColumn(input.planned_date) ?? null,
    description: input.description ?? null,
    location: input.location ?? null,
    checklist: input.checklist ?? null,
  };

  const row = await Insert(TaskTable)
    .values({ id, done_date: null, ...fields })
    .onConflictDoUpdate([TaskTable.c.id], fields)
    .returning(...TaskTable.star)
    .one(client);
  return toApiTask(row);
};

export const updateTask = async (
  id: string,
  input: z.infer<typeof updateTaskSchema>,
): Promise<ReturnType<typeof toApiTask>> => {
  using client = await smartClient();
  const doneDate = toDateColumn(input.done_date);
  const plannedDate = toDateColumn(input.planned_date);

  const row = await Update(TaskTable)
    .set({
      ...(input.text !== undefined ? { text: input.text } : {}),
      ...(doneDate !== undefined ? { done_date: doneDate } : {}),
      ...(plannedDate !== undefined ? { planned_date: plannedDate } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.checklist !== undefined ? { checklist: input.checklist } : {}),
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
