import { DateTime } from "luxon";

import type { Habit, JournalEvent, Task } from "./api";
import { eventsOn, eventTitle } from "./calendarEvents";
import { eventCovers, eventStartsOn, shiftDay } from "./journalEvents";
import type { JournalNotification } from "./notifications";
import type { CalendarEvent } from "./shell";

// What one day's column of the calendar holds, and where each thing goes.
// Dates are `YYYY-MM-DD`, and a `zone` is the phone's unless named.
// Times of day are minutes on the clock, so a 23 or 25 hour day lines up.

/** The phone's events were seen to reach a year each way. */
export const DAYS_EACH_WAY = 365;
export const DAY_MINUTES = 24 * 60;
/** A shorter one is drawn this long, to be read and tapped. */
export const SHORTEST_MINUTES = 45;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const MINUTE_MILLIS = 60_000;
const DAY_MILLIS = DAY_MINUTES * MINUTE_MILLIS;

/** What of the journal's the calendar draws, notifications aside. */
export type Journal = {
  events: JournalEvent[];
  tasks: Task[];
  habits: Habit[];
};

/** One of the journal's own events, as drawn for the day `on`. */
type JournalSource = {
  kind: "journal";
  journalEvent: JournalEvent;
  /** The one it's for, null for an event with a name. */
  habit: Habit | null;
  /** The day this one starts on. */
  on: string;
  done: boolean;
};

export type Source =
  | { kind: "event"; event: CalendarEvent }
  | { kind: "notification"; notification: JournalNotification }
  | JournalSource
  | { kind: "todo"; task: Task; done: boolean };

type Span = Source & { start: number; end: number };

type Laned = Span & { top: number; bottom: number; lane: number };

/** Drawn from `top` to `bottom`, in the `lane`th of `lanes` equal widths. */
export type TimedItem = Laned & { lanes: number };

export type DayItems = { allDay: Source[]; timed: TimedItem[] };

// ============= Days =============

/** The first and last day of the calendar. */
export const calendarRange = (today: string) => {
  const first = shiftDay(today, -DAYS_EACH_WAY);
  const last = shiftDay(today, DAYS_EACH_WAY);

  return { first, last };
};

/** Every day of the calendar, today in the middle. */
export const calendarDates = (today: string): string[] => {
  const { first } = calendarRange(today);
  const length = 2 * DAYS_EACH_WAY + 1;

  return Array.from({ length }, (_, i) => shiftDay(first, i));
};

/** The day an address names, `today` when it's none of the calendar's. */
export const dayFromQuery = (param: unknown, today: string): string => {
  if (typeof param !== "string" || !DATE_PATTERN.test(param)) return today;

  const { first, last } = calendarRange(today);
  const isDate = DateTime.fromISO(param, { zone: "utc" }).isValid;

  return isDate && param >= first && param <= last ? param : today;
};

// ============= What a day holds =============

const clockMinutes = (millis: number, zone: string): number => {
  const { hour, minute } = DateTime.fromMillis(millis, { zone });

  return hour * 60 + minute;
};

// The part of a timed event on `date`.
const eventSpan = (
  event: CalendarEvent & { allDay: false },
  date: string,
  zone: string,
): Span => {
  const day = DateTime.fromISO(date, { zone }).startOf("day");
  const dayEnd = day.plus({ days: 1 }).startOf("day").toMillis();

  const startsBefore = event.start < day.toMillis();
  const start = startsBefore ? 0 : clockMinutes(event.start, zone);
  let end = DAY_MINUTES;
  if (event.end < dayEnd) end = clockMinutes(event.end, zone);
  // The clock went back under it.
  if (end < start) {
    const length = (event.end - event.start) / MINUTE_MILLIS;
    end = Math.min(DAY_MINUTES, start + length);
  }

  return { kind: "event", event, start, end };
};

// The parts on `date` of a time that starts that day or the one before.
const timedParts = (
  date: string,
  time: string,
  minutes: number,
  startsOn: (day: string) => boolean,
): { start: number; end: number; on: string }[] => {
  const [hour, minute] = time.split(":").map(Number);
  const startOfDay = hour! * 60 + minute!;

  return [-1, 0].flatMap((offset) => {
    const on = shiftDay(date, offset);
    if (!startsOn(on)) return [];

    const from = startOfDay + offset * DAY_MINUTES;
    const start = Math.max(0, from);
    const end = Math.min(DAY_MINUTES, from + minutes);
    return end <= start ? [] : [{ start, end, on }];
  });
};

// A notification's weekly time on `date`.
const notificationSpans = (
  notification: JournalNotification,
  date: string,
): Span[] => {
  const { time, minutes, days } = notification;
  if (minutes === null) return [];

  const startsOn = (day: string) => {
    const { weekday } = DateTime.fromISO(day, { zone: "utc" });
    return days.includes(weekday);
  };
  const parts = timedParts(date, time, minutes, startsOn);

  return parts.map(({ start, end }) => ({
    kind: "notification",
    notification,
    start,
    end,
  }));
};

// None for a habit that's gone, or stopped on a day not gone.
const journalSource = (
  journalEvent: JournalEvent,
  on: string,
  habits: Habit[],
  today: string,
): JournalSource | undefined => {
  const source = { kind: "journal" as const, journalEvent, on };
  const { habit_id } = journalEvent;
  if (habit_id === null) return { ...source, habit: null, done: false };

  const habit = habits.find((h) => h.id === habit_id);
  if (habit === undefined || (!habit.active && on >= today)) return undefined;

  return { ...source, habit, done: habit.done_dates.includes(on) };
};

const journalSpans = (
  journalEvent: JournalEvent,
  date: string,
  habits: Habit[],
  today: string,
): Span[] => {
  const { time, minutes } = journalEvent;
  if (time === null || minutes === null) return [];

  const startsOn = (day: string) => eventStartsOn(journalEvent, day);
  const parts = timedParts(date, time, minutes, startsOn);

  return parts.flatMap(({ start, end, on }) => {
    const source = journalSource(journalEvent, on, habits, today);
    return source === undefined ? [] : [{ ...source, start, end }];
  });
};

// A todo's time, on the day it's planned for, done or not.
const todoSpans = (task: Task, date: string): Span[] => {
  const { timing, planned_date } = task;
  if (timing === null) return [];

  const startsOn = (day: string) => day === planned_date;
  const parts = timedParts(date, timing.time, timing.minutes, startsOn);
  const done = task.done_date !== null;

  return parts.map(({ start, end }) => ({
    kind: "todo",
    task,
    done,
    start,
    end,
  }));
};

// An event that sits in the all-day strip: all day, or a day long or more.
const lastsDay = (event: CalendarEvent): boolean => {
  return event.allDay || event.end - event.start >= DAY_MILLIS;
};

/** What the all-day strip of `date` holds, the phone's events first. */
export const allDayOn = (
  date: string,
  events: CalendarEvent[],
  journal: Journal,
  today: string,
  zone = "system",
): Source[] => {
  const phone = eventsOn(events, date, zone).filter(lastsDay);
  const own = journal.events.flatMap((journalEvent) => {
    const isAllDay = journalEvent.time === null;
    if (!isAllDay || !eventCovers(journalEvent, date)) return [];

    const source = journalSource(journalEvent, date, journal.habits, today);
    return source === undefined ? [] : [source];
  });

  return [...phone.map((event) => ({ kind: "event" as const, event })), ...own];
};

// Those drawn over each other, in a chain, share one set of widths.
const layOut = (spans: Span[], shortest: number): TimedItem[] => {
  const drawn = spans.map((span) => {
    const top = Math.min(span.start, DAY_MINUTES - shortest);
    const bottom = Math.max(span.end, top + shortest);
    return { ...span, top, bottom };
  });
  drawn.sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  const placed: TimedItem[] = [];
  let chain: Laned[] = [];
  // Where the last one in each lane ends.
  let laneEnds: number[] = [];
  let chainEnd = 0;
  const closeChain = () => {
    const lanes = laneEnds.length;
    chain.forEach((item) => placed.push({ ...item, lanes }));
    chain = [];
    laneEnds = [];
  };

  for (const item of drawn) {
    if (item.top >= chainEnd) closeChain();

    let lane = laneEnds.findIndex((end) => end <= item.top);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.bottom;
    chainEnd = Math.max(chainEnd, item.bottom);
    chain.push({ ...item, lane });
  }
  closeChain();

  return placed;
};

/**
 * What the column of `date` holds: the events, the todos with a time, and each
 * notification with a length on none of the days before `today`. A box is
 * `shortest` minutes long at least.
 */
export const dayItems = (
  date: string,
  events: CalendarEvent[],
  notifications: JournalNotification[],
  journal: Journal,
  today: string,
  zone = "system",
  shortest = SHORTEST_MINUTES,
): DayItems => {
  const allDay = allDayOn(date, events, journal, today, zone);

  const spans: Span[] = eventsOn(events, date, zone).flatMap((event) =>
    event.allDay || lastsDay(event) ? [] : [eventSpan(event, date, zone)],
  );
  if (date >= today) {
    spans.push(...notifications.flatMap((n) => notificationSpans(n, date)));
  }
  spans.push(
    ...journal.events.flatMap((e) =>
      journalSpans(e, date, journal.habits, today),
    ),
    ...journal.tasks.flatMap((task) => todoSpans(task, date)),
  );

  return { allDay, timed: layOut(spans, shortest) };
};

/** What a thing is called on screen. */
export const itemTitle = (item: Source): string => {
  switch (item.kind) {
    case "event":
      return eventTitle(item.event);
    case "notification":
      return item.notification.name;
    case "journal":
      return item.habit?.text ?? item.journalEvent.name ?? "";
    case "todo":
      return item.task.text;
  }
};

export const isItemDone = (item: Source): boolean => {
  return (item.kind === "journal" || item.kind === "todo") && item.done;
};

/**
 * The first thing of `today` that starts after `nowMinutes`: an event, a
 * habit's included, a todo or a notification with a length, none of them done.
 * `start` is in minutes on the clock. All-day events have no time.
 */
export const nextTimed = (
  today: string,
  nowMinutes: number,
  events: CalendarEvent[],
  notifications: JournalNotification[],
  journal: Journal,
  zone = "system",
): { start: number; title: string } | undefined => {
  const { allDay, timed } = dayItems(
    today,
    events,
    notifications,
    journal,
    today,
    zone,
  );
  // A timed event of a day or more sits with the all-day ones.
  const long = allDay.flatMap((item) =>
    item.kind !== "event" || item.event.allDay
      ? []
      : [eventSpan(item.event, today, zone)],
  );
  const ahead = [...long, ...timed].filter(
    (span) => span.start > nowMinutes && !isItemDone(span),
  );
  const next = ahead.sort((a, b) => a.start - b.start).at(0);
  if (next === undefined) return undefined;

  return { start: next.start, title: itemTitle(next) };
};

/** An event's color as a style may take it, undefined for any other text. */
export const eventColor = (color: string | null): string | undefined => {
  return color !== null && COLOR_PATTERN.test(color) ? color : undefined;
};

/** The hour, 0 to 23, at `offset` down a day's hours drawn `height` tall. */
export const hourAt = (offset: number, height: number): number => {
  const hour = Math.floor((offset / height) * 24);

  return Math.min(23, Math.max(0, hour));
};
