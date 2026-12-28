import { DateTime } from "luxon";

import type { JournalEvent, SaveEventBody } from "./api";
import { weekOf } from "./habitWeek";
import { lengthBetween } from "./notificationEnd";

// Which days one of the journal's own events falls on, and what saving or
// deleting it leaves. Days are `YYYY-MM-DD`.

/** When an event falls: what `eventStartsOn` and `firstDay` read. */
type Days = Pick<
  JournalEvent,
  "start_date" | "repeat" | "until_date" | "skipped_dates"
>;

type Repeat = NonNullable<JournalEvent["repeat"]>;

/** What the event form holds. */
export type EventDraft = {
  name: string;
  description: string;
  location: string;
  date: string;
  /** The last day of an all-day one that's once. */
  lastDate: string;
  allDay: boolean;
  time: string;
  end: string;
  unit: Repeat["unit"] | "never";
  /** As typed. */
  every: string;
  /** Sent by a weekly one. */
  days: number[];
  /** Minutes before the start, null for no ring. */
  before: number | null;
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

// Days, Sunday weeks, months or years from `from` to `date`.
const unitsBetween = (
  unit: Repeat["unit"],
  from: string,
  date: string,
): number => {
  const start = toDay(from);
  const day = toDay(date);

  switch (unit) {
    case "day":
      return day.diff(start, "days").days;
    case "week": {
      const sunday = toDay(weekOf(date)[0]!);
      return sunday.diff(toDay(weekOf(from)[0]!), "weeks").weeks;
    }
    case "month":
      return (day.year - start.year) * 12 + day.month - start.month;
    case "year":
      return day.year - start.year;
  }
};

// The days of the period `units` after `from`'s, some maybe before `from`.
const periodDays = (from: string, repeat: Repeat, units: number): string[] => {
  switch (repeat.unit) {
    case "day":
      return [shiftDay(from, units)];
    case "week": {
      const week = weekOf(shiftDay(weekOf(from)[0]!, units * 7));
      return week.filter((date) => repeat.days!.includes(weekdayOf(date)));
    }
    // Luxon takes a shorter month's last day, counting from `from`.
    case "month":
      return [toDay(from).plus({ months: units }).toISODate()!];
    case "year":
      return [toDay(from).plus({ years: units }).toISODate()!];
  }
};

/** The first day the event falls on, null when it falls on none. */
export const firstDay = (event: Days): string | null => {
  const { start_date, repeat, until_date, skipped_dates } = event;
  if (repeat === null) return start_date;
  // No weekday picked: no period would ever hold a day.
  if (repeat.days?.length === 0) return null;

  // Ends: only so many days are skipped.
  for (let units = 0; ; units += repeat.every) {
    for (const date of periodDays(start_date, repeat, units)) {
      if (date < start_date) continue;
      if (until_date !== null && date > until_date) return null;
      if (!skipped_dates.includes(date)) return date;
    }
  }
};

/** Whether the event starts on `date`: once, or one of its repeats. */
export const eventStartsOn = (event: Days, date: string): boolean => {
  const { start_date, repeat, until_date, skipped_dates } = event;
  if (repeat === null) return date === start_date;
  if (date < start_date) return false;
  if (until_date !== null && date > until_date) return false;
  if (skipped_dates.includes(date)) return false;

  const units = unitsBetween(repeat.unit, start_date, date);
  if (units % repeat.every !== 0) return false;

  return periodDays(start_date, repeat, units).includes(date);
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
 * The `until_date` that drops `date` and every later day of a repeating event,
 * null when no day is left before it: then the event is deleted.
 */
export const untilBefore = (event: Days, date: string): string | null => {
  const until = shiftDay(date, -1);
  const first = firstDay(event);

  return first === null || first > until ? null : until;
};

/** The event as it's saved, to send again with one field changed. */
export const storedBody = (event: JournalEvent): SaveEventBody => {
  const { name, description, location, start_date, end_date } = event;
  const { time, minutes, notify_minutes, repeat } = event;
  const { until_date, skipped_dates } = event;

  return {
    name,
    description,
    location,
    start_date,
    end_date,
    time,
    minutes,
    notify_minutes,
    repeat,
    until_date,
    skipped_dates,
  };
};

/**
 * The event with the day `date` left out too, null when no day would be left:
 * then it's deleted. `date` is the day that occurrence starts on.
 */
export const skipping = (
  event: JournalEvent,
  date: string,
): SaveEventBody | null => {
  const skipped = new Set([...event.skipped_dates, date]);
  const body = { ...storedBody(event), skipped_dates: [...skipped] };

  return firstDay(body) === null ? null : body;
};

/**
 * A weekly repeat's days once its start moves: `from`'s weekday, picked alone,
 * moves to `to`'s. A `stored` weekly repeat keeps its days.
 */
export const movedWeekdays = (
  days: number[],
  move: { from: string; to: string; stored?: JournalEvent["repeat"] },
): number[] => {
  const { from, to, stored } = move;
  const isOfDay = days.length === 1 && days[0] === weekdayOf(from);
  if (stored?.unit === "week" || !isOfDay) return days;

  return [weekdayOf(to)];
};

const textOrNull = (text: string): string | null => {
  const trimmed = text.trim();

  return trimmed === "" ? null : trimmed;
};

/** What saving the draft sends. Skipped days and the end stay `stored`'s. */
export const toEventBody = (
  draft: EventDraft,
  stored?: JournalEvent,
): SaveEventBody => {
  const { name, date, lastDate, allDay, time, unit } = draft;

  const repeat =
    unit === "never"
      ? null
      : {
          every: Number(draft.every),
          unit,
          days: unit === "week" ? draft.days : null,
        };
  const hasLastDay = allDay && repeat === null && lastDate > date;
  const isOnce = repeat === null;
  // An end before the start would leave no day.
  const until = stored?.until_date ?? null;
  const isPastEnd = until !== null && until < date;

  return {
    name,
    description: textOrNull(draft.description),
    location: textOrNull(draft.location),
    start_date: date,
    end_date: hasLastDay ? lastDate : null,
    time: allDay ? null : time,
    minutes: allDay ? null : lengthBetween(time, draft.end),
    notify_minutes: allDay ? null : draft.before,
    repeat,
    until_date: isOnce || isPastEnd ? null : until,
    skipped_dates: isOnce ? [] : (stored?.skipped_dates ?? []),
  };
};
