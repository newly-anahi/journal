import { DateTime } from "luxon";

import type { JournalEvent, SaveEventBody } from "./api";
import { lengthBetween } from "./notificationEnd";

// Which days one of the journal's own events falls on, and what saving or
// deleting it leaves. Days are `YYYY-MM-DD`.

/** When an event falls: what `eventStartsOn` and `firstDay` read. */
type Days = Pick<JournalEvent, "start_date" | "days" | "until_date">;

/** What the event form holds. */
export type EventDraft = {
  name: string | null;
  habit_id: string | null;
  date: string;
  /** The last day of an all-day one that isn't weekly. */
  lastDate: string;
  allDay: boolean;
  time: string;
  end: string;
  weekly: boolean;
  days: number[];
  notifies: boolean;
  /** Kept: the form doesn't show it. */
  until_date: string | null;
};

const toDay = (date: string): DateTime => {
  return DateTime.fromISO(date, { zone: "utc" });
};

/** Monday is 1, as `days` counts. */
export const weekdayOf = (date: string): number => {
  return toDay(date).weekday;
};

export const shiftDay = (date: string, days: number): string => {
  return toDay(date).plus({ days }).toISODate()!;
};

/** The first day the event falls on, null when it falls on none. */
export const firstDay = (event: Days): string | null => {
  const { start_date, days, until_date } = event;
  if (days === null) return start_date;

  const week = Array.from({ length: 7 }, (_, i) => shiftDay(start_date, i));
  const first = week.find((date) => days.includes(weekdayOf(date)));
  if (first === undefined) return null;

  return until_date !== null && first > until_date ? null : first;
};

/** Whether the event starts on `date`: once, or one of its weekly days. */
export const eventStartsOn = (event: Days, date: string): boolean => {
  const { start_date, days, until_date } = event;
  if (days === null) return date === start_date;
  if (date < start_date) return false;
  if (until_date !== null && date > until_date) return false;

  return days.includes(weekdayOf(date));
};

/** Whether an all-day event is on `date`, one of several days included. */
export const eventCovers = (
  event: Days & Pick<JournalEvent, "end_date">,
  date: string,
): boolean => {
  const { start_date, end_date } = event;
  if (end_date === null) return eventStartsOn(event, date);

  return date >= start_date && date <= end_date;
};

/**
 * The `until_date` that drops `date` and every later day of a weekly event,
 * null when no day is left before it: then the event is deleted.
 */
export const untilBefore = (event: Days, date: string): string | null => {
  const until = shiftDay(date, -1);
  const first = firstDay(event);

  return first === null || first > until ? null : until;
};

/** The event as it's saved, to send again with one field changed. */
export const storedBody = (event: JournalEvent): SaveEventBody => {
  const { name, habit_id, start_date, end_date, time } = event;
  const { minutes, notifies, days, until_date } = event;

  return {
    name,
    habit_id,
    start_date,
    end_date,
    time,
    minutes,
    notifies,
    days,
    until_date,
  };
};

export const toEventBody = (draft: EventDraft): SaveEventBody => {
  const { name, habit_id, date, lastDate, allDay, time, weekly } = draft;
  const hasLastDay = allDay && !weekly && lastDate > date;

  return {
    name,
    habit_id,
    start_date: date,
    end_date: hasLastDay ? lastDate : null,
    time: allDay ? null : time,
    minutes: allDay ? null : lengthBetween(time, draft.end),
    notifies: !allDay && draft.notifies,
    days: weekly ? draft.days : null,
    until_date: weekly ? draft.until_date : null,
  };
};
