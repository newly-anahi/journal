import {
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

// Each refine says what one of the table's CHECKs does.
export const saveEventSchema = z
  .object({
    name: ciphertext.nullable(),
    habit_id: z.uuid().nullable(),
    start_date: calendarDate,
    end_date: calendarDate.nullable(),
    time: time.nullable(),
    minutes: z.number().int().min(1).max(1439).nullable(),
    notifies: z.boolean(),
    days: days.nullable(),
    until_date: calendarDate.nullable(),
  })
  .refine(
    (event) => (event.name === null) === (event.habit_id !== null),
    "Send a name or a habit_id, and not both",
  )
  .refine(
    (event) => (event.time === null) === (event.minutes === null),
    "Send time and minutes together, or neither",
  )
  .refine(
    (event) => event.time !== null || !event.notifies,
    "An all-day event can't notify",
  )
  .refine(
    (event) =>
      event.end_date === null || (event.time === null && event.days === null),
    "Only an all-day event that isn't weekly has an end_date",
  )
  .refine(
    (event) => event.end_date === null || event.end_date > event.start_date,
    "end_date must be after start_date",
  )
  .refine(
    (event) => event.until_date === null || event.days !== null,
    "Only a weekly event has an until_date",
  )
  .refine(
    (event) =>
      event.until_date === null || event.until_date >= event.start_date,
    "until_date can't be before start_date",
  );

const toApiDate = (date: DateTime | null) => {
  return date === null ? null : date.toISODate();
};

const toDateColumn = (date: string | null) => {
  return date === null ? null : calendarDateToDateTime(date);
};

const toApiEvent = (row: Event.t) => ({
  id: row.id,
  number: row.number,
  name: row.name,
  habit_id: row.habit_id,
  start_date: row.start_date.toISODate(),
  end_date: toApiDate(row.end_date),
  time: row.time === null ? null : row.time.toFormat("HH:mm"),
  minutes: row.minutes,
  notifies: row.notifies,
  days: row.days,
  until_date: toApiDate(row.until_date),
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

/**
 * Creates the event, or replaces the one with this id, `number` kept.
 * A missing habit is a 404.
 */
export const saveEvent = async (
  id: string,
  input: z.infer<typeof saveEventSchema>,
): Promise<ApiEvent> => {
  using client = await smartClient();
  const fields = {
    name: input.name,
    habit_id: input.habit_id,
    start_date: calendarDateToDateTime(input.start_date),
    end_date: toDateColumn(input.end_date),
    time: input.time === null ? null : toColumnTime(input.time),
    minutes: input.minutes,
    notifies: input.notifies,
    days: input.days,
    until_date: toDateColumn(input.until_date),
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
