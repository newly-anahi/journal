import {
  cast,
  Delete,
  EventTable,
  Insert,
  Op,
  Select,
  smartClient,
} from "@journal/db";
import type { Event } from "@journal/db";
import type { DateTime } from "luxon";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";
import { days, time, toColumnTime } from "./notifications.js";

const repeatUnit = z.enum(["day", "week", "month", "year"]);

// One field, so half can't be sent.
const repeatSchema = z
  .object({
    every: z.int().min(1).max(999),
    unit: repeatUnit,
    days: days.nullable(),
  })
  .refine(
    (repeat) => (repeat.days !== null) === (repeat.unit === "week"),
    "Send days for a weekly repeat, and for no other",
  );

// Each refine says what one of the table's CHECKs does.
export const saveEventSchema = z
  .object({
    name: ciphertext,
    description: ciphertext.nullable(),
    location: ciphertext.nullable(),
    start_date: calendarDate,
    end_date: calendarDate.nullable(),
    time: time.nullable(),
    minutes: z.number().int().min(1).max(1439).nullable(),
    notify_minutes: z.int().min(0).max(1440).nullable(),
    repeat: repeatSchema.nullable(),
    until_date: calendarDate.nullable(),
    skipped_dates: z
      .array(calendarDate)
      .refine(
        (dates) => new Set(dates).size === dates.length,
        "A date is skipped twice",
      ),
  })
  .refine(
    (event) => (event.time === null) === (event.minutes === null),
    "Send time and minutes together, or neither",
  )
  .refine(
    (event) => event.time !== null || event.notify_minutes === null,
    "An all-day event can't notify",
  )
  .refine(
    (event) =>
      event.end_date === null || (event.time === null && event.repeat === null),
    "Only an all-day event that doesn't repeat has an end_date",
  )
  .refine(
    (event) => event.end_date === null || event.end_date > event.start_date,
    "end_date must be after start_date",
  )
  .refine(
    (event) => event.until_date === null || event.repeat !== null,
    "Only a repeating event has an until_date",
  )
  .refine(
    (event) =>
      event.until_date === null || event.until_date >= event.start_date,
    "until_date can't be before start_date",
  )
  .refine(
    (event) => event.skipped_dates.length === 0 || event.repeat !== null,
    "Only a repeating event has skipped_dates",
  );

const toApiDate = (date: DateTime | null) => {
  return date === null ? null : date.toISODate();
};

const toDateColumn = (date: string | null) => {
  return date === null ? null : calendarDateToDateTime(date);
};

// Sent as typed: a list of DateTimes would be sent as quoted JSON.
const toDateArrayColumn = (dates: string[]) => {
  return cast<DateTime[], "date[]">(dates, "date[]");
};

const toRepeatColumns = (repeat: z.infer<typeof repeatSchema> | null) => {
  return {
    repeat_every: repeat?.every ?? null,
    repeat_unit: repeat?.unit ?? null,
    days: repeat?.days ?? null,
  };
};

const toApiRepeat = (row: Event.t) => {
  if (row.repeat_every === null) return null;

  return {
    every: row.repeat_every,
    unit: repeatUnit.parse(row.repeat_unit),
    days: row.days,
  };
};

// For an app from before the update, still open on a phone.
// Today's app drops them. They go with the next update.
const toOldAppFields = (row: Event.t) => {
  // It reads once and every week: the rest it shows once, silent.
  const isEveryWeek = row.repeat_unit === "week" && row.repeat_every === 1;
  const isReadable =
    row.repeat_every === null ||
    (isEveryWeek && row.skipped_dates.length === 0);

  return {
    habit_id: null,
    notifies: isReadable && row.notify_minutes !== null,
    days: isEveryWeek ? row.days : null,
  };
};

const toApiEvent = (row: Event.t) => ({
  id: row.id,
  number: row.number,
  name: row.name,
  description: row.description,
  location: row.location,
  start_date: row.start_date.toISODate(),
  end_date: toApiDate(row.end_date),
  time: row.time === null ? null : row.time.toFormat("HH:mm"),
  minutes: row.minutes,
  notify_minutes: row.notify_minutes,
  repeat: toApiRepeat(row),
  until_date: toApiDate(row.until_date),
  skipped_dates: row.skipped_dates.map((date) => date.toISODate()),
  ...toOldAppFields(row),
});

type ApiEvent = ReturnType<typeof toApiEvent>;

/** Every event, by first day and time, then `number`. */
export const listEvents = async (): Promise<ApiEvent[]> => {
  using client = await smartClient();
  const rows = await Select(...EventTable.star)
    .from(EventTable)
    .orderBy(EventTable.c.start_date, "asc")
    .orderBy(EventTable.c.time, "asc")
    .orderBy(EventTable.c.number, "asc")
    .many(client);

  return rows.map(toApiEvent);
};

/** Creates the event, or replaces the one with this id, `number` kept. */
export const saveEvent = async (
  id: string,
  input: z.infer<typeof saveEventSchema>,
): Promise<ApiEvent> => {
  using client = await smartClient();
  const fields = {
    name: input.name,
    description: input.description,
    location: input.location,
    start_date: calendarDateToDateTime(input.start_date),
    end_date: toDateColumn(input.end_date),
    time: input.time === null ? null : toColumnTime(input.time),
    minutes: input.minutes,
    notify_minutes: input.notify_minutes,
    ...toRepeatColumns(input.repeat),
    until_date: toDateColumn(input.until_date),
    skipped_dates: toDateArrayColumn(input.skipped_dates),
  };

  const row = await Insert(EventTable)
    .values({ id, ...fields })
    .onConflictDoUpdate([EventTable.c.id], fields)
    .returning(...EventTable.star)
    .one(client);

  return toApiEvent(row);
};

export const deleteEvent = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(EventTable).where(Op.eq(EventTable.c.id, id)).execute(client);
};
