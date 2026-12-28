import {
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
  TaskTable,
  Update,
} from "@journal/db";
import type { SmartClient, Task } from "@journal/db";
import type { DateTime } from "luxon";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { BadRequest, NotFound } from "../errors.js";
import { nextRepeatDate } from "../next-repeat-date.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";
import { time, toColumnTime } from "./notifications.js";

const repeatUnit = z.enum(["day", "week", "month"]);

// `on` is the fixed date, or null to count from the day it's done.
const repeatSchema = z.object({
  every: z.int().min(1).max(999),
  unit: repeatUnit,
  on: calendarDate.nullable(),
});

// The time of day on `planned_date`. One field, so half can't be sent.
const timingSchema = z.object({
  time,
  minutes: z.number().int().min(1).max(1439),
  // Before `time`, null for never.
  notify_minutes: z.int().min(0).max(1440).nullable(),
});

const NO_DAY_FOR_TIMING = "A todo with no day can't have a timing";

const createFields = z.object({
  id: z.uuid().optional(),
  text: ciphertext,
  planned_date: calendarDate.nullable().optional(),
  description: ciphertext.nullable().optional(),
  location: ciphertext.nullable().optional(),
  checklist: ciphertext.nullable().optional(),
  repeat: repeatSchema.nullable().optional(),
  timing: timingSchema.nullable().optional(),
});

// `id` is the client's own, so a create can be sent again.
export const createTaskSchema = createFields.refine(
  (body) => body.timing == null || body.planned_date != null,
  NO_DAY_FOR_TIMING,
);

// Partial (PATCH): a field left out stays as it is. `done_date` is the day
// the task was done, or null to mark it not done. `planned_date` is the day
// picked for it, or null for any time. `description`, `location`,
// `checklist`, `repeat` and `timing` are null for none.
// Clearing the day clears the timing, whatever `timing` says.
// `next_checklist` is for the todo a tick makes.
// Left out, `checklist` is copied.
export const updateTaskSchema = z
  .object({
    text: ciphertext.optional(),
    done_date: calendarDate.nullable().optional(),
    planned_date: calendarDate.nullable().optional(),
    description: ciphertext.nullable().optional(),
    location: ciphertext.nullable().optional(),
    checklist: ciphertext.nullable().optional(),
    repeat: repeatSchema.nullable().optional(),
    timing: timingSchema.nullable().optional(),
    next_checklist: ciphertext.nullable().optional(),
  })
  .refine(
    (body) =>
      Object.entries(body).some(
        ([field, value]) => field !== "next_checklist" && value !== undefined,
      ),
    "Must send at least one of text, done_date, planned_date, description, location, checklist, repeat, timing",
  );

// Undefined (left out) and null (cleared) pass through.
const toDateColumn = (
  date: string | null | undefined,
): DateTime | null | undefined => {
  return date == null ? date : calendarDateToDateTime(date);
};

const toRepeatColumns = (
  repeat: z.infer<typeof repeatSchema> | null,
  stored?: Task.t,
) => {
  if (repeat === null) {
    return {
      repeat_every: null,
      repeat_unit: null,
      repeat_on: null,
      repeat_month_day: null,
    };
  }

  const on = repeat.on === null ? null : calendarDateToDateTime(repeat.on);
  const isMonthly = repeat.unit === "month";
  // A short month clamps `on`, so an unchanged one keeps its aim.
  const keepsAim =
    stored?.repeat_unit === "month" &&
    stored.repeat_on?.toISODate() === repeat.on;
  const monthDay = keepsAim ? stored.repeat_month_day : on?.day;

  return {
    repeat_every: repeat.every,
    repeat_unit: repeat.unit,
    repeat_on: on,
    repeat_month_day: isMonthly && on !== null ? monthDay : null,
  };
};

const toApiRepeat = (row: Task.t) => {
  if (row.repeat_every === null) return null;

  return {
    every: row.repeat_every,
    unit: repeatUnit.parse(row.repeat_unit),
    on: row.repeat_on === null ? null : row.repeat_on.toISODate(),
  };
};

const toTimingColumns = (timing: z.infer<typeof timingSchema> | null) => {
  if (timing === null) {
    return { time: null, minutes: null, notify_minutes: null };
  }

  return {
    time: toColumnTime(timing.time),
    minutes: timing.minutes,
    notify_minutes: timing.notify_minutes,
  };
};

const toApiTiming = (row: Task.t) => {
  // The table sets or clears the two together.
  if (row.time === null || row.minutes === null) return null;

  return {
    time: row.time.toFormat("HH:mm"),
    minutes: row.minutes,
    notify_minutes: row.notify_minutes,
    // For an app from before the update, still open on a phone.
    // Today's app drops it. It goes with the next update.
    notifies: row.notify_minutes !== null,
  };
};

// The dates are plain YYYY-MM-DD, not full ISO instants, like entry.entry_date.
const toApiTask = (row: Task.t) => ({
  id: row.id,
  number: row.number,
  text: row.text,
  done_date: row.done_date === null ? null : row.done_date.toISODate(),
  planned_date: row.planned_date === null ? null : row.planned_date.toISODate(),
  description: row.description,
  location: row.location,
  checklist: row.checklist,
  repeat: toApiRepeat(row),
  timing: toApiTiming(row),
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
    ...toRepeatColumns(input.repeat ?? null),
    ...toTimingColumns(input.timing ?? null),
  };

  const row = await Insert(TaskTable)
    .values({ id, done_date: null, ...fields })
    .onConflictDoUpdate([TaskTable.c.id], fields)
    .returning(...TaskTable.star)
    .one(client);
  return toApiTask(row);
};

/**
 * Makes the todo after `done`, if it repeats and none was made from it yet.
 * `checklist` undefined copies the one `done` has.
 */
const createNextTask = async (
  client: SmartClient,
  done: Task.t,
  doneDate: DateTime,
  checklist: string | null | undefined,
): Promise<void> => {
  const repeat = toApiRepeat(done);
  if (repeat === null) return;

  const made = await Select(...TaskTable.star)
    .from(TaskTable)
    .where(Op.eq(TaskTable.c.repeated_from, done.id))
    .opt(client);
  if (made !== undefined) return;

  const next = nextRepeatDate(
    {
      every: repeat.every,
      unit: repeat.unit,
      on: done.repeat_on,
      monthDay: done.repeat_month_day,
    },
    doneDate,
  );
  await Insert(TaskTable)
    .values({
      id: randomUUID(),
      text: done.text,
      done_date: null,
      planned_date: next,
      description: done.description,
      location: done.location,
      checklist: checklist === undefined ? done.checklist : checklist,
      repeat_every: done.repeat_every,
      repeat_unit: done.repeat_unit,
      repeat_on: done.repeat_on === null ? null : next,
      repeat_month_day: done.repeat_month_day,
      repeated_from: done.id,
      ...toTimingColumns(toApiTiming(done)),
    })
    .execute(client);
};

/**
 * Changes these fields. Ticking a repeating task makes the next one,
 * and unticking it deletes that one if it's still open.
 */
export const updateTask = async (
  id: string,
  input: z.infer<typeof updateTaskSchema>,
): Promise<ReturnType<typeof toApiTask>> => {
  using client = await smartClient();
  const doneDate = toDateColumn(input.done_date);
  const plannedDate = toDateColumn(input.planned_date);

  // tx: a tick and the todo it makes, or neither
  return await client.tx(async (client) => {
    const before = await Select(...TaskTable.star)
      .from(TaskTable)
      .where(Op.eq(TaskTable.c.id, id))
      .forUpdate()
      .opt(client);
    if (before === undefined) throw new NotFound();

    const day = plannedDate === undefined ? before.planned_date : plannedDate;
    // An app from before `timing` clears a day without it.
    const timing = plannedDate === null ? null : input.timing;
    if (timing != null && day === null) {
      throw new BadRequest(NO_DAY_FOR_TIMING);
    }

    const row = await Update(TaskTable)
      .set({
        ...(input.text !== undefined ? { text: input.text } : {}),
        ...(doneDate !== undefined ? { done_date: doneDate } : {}),
        ...(plannedDate !== undefined ? { planned_date: plannedDate } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.checklist !== undefined
          ? { checklist: input.checklist }
          : {}),
        ...(input.repeat !== undefined
          ? toRepeatColumns(input.repeat, before)
          : {}),
        ...(timing !== undefined ? toTimingColumns(timing) : {}),
      })
      .where(Op.eq(TaskTable.c.id, id))
      .returning(...TaskTable.star)
      .one(client);

    const wasDone = before.done_date !== null;
    if (!wasDone && row.done_date !== null) {
      await createNextTask(client, row, row.done_date, input.next_checklist);
    }
    if (wasDone && row.done_date === null) {
      await Delete(TaskTable)
        .where(
          Op.and(
            Op.eq(TaskTable.c.repeated_from, id),
            Op.isNull(TaskTable.c.done_date),
          ),
        )
        .execute(client);
    }

    return toApiTask(row);
  });
};

export const deleteTask = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(TaskTable).where(Op.eq(TaskTable.c.id, id)).execute(client);
};
