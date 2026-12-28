import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { DateTime } from "luxon";

import type { Habit, JournalEvent, Task } from "./api";
import { formatTime } from "./dates";
import { countDoneInWeek, isWeekMet, weekAsked } from "./habitWeek";
import { eventStartsOn } from "./journalEvents";
import {
  type JournalNotification,
  listsThings,
  notifiedHabits,
} from "./notifications";
import type { Rang } from "./notificationTap";
import { oneLine } from "./oneLine";
import { tasksForDay } from "./tasksForDay";

const DAYS_AHEAD = 14;
// Twice the days ahead, so one still showing shares no id with those planned.
const DAY_IDS = 28;
const IDS_PER_NOTIFICATION = 100;
// A thing's ids are its `number * 100` plus a place.
// A notification's name alone takes its weekdays, 1 to 7.
const FIRST_LISTED_ID = 10;
const ONCE_EVENT_PLACE = 0;
const TODO_PLACE = 70;
const REPEATING_EVENT_PLACE = 72;
// Roughly what fits on a notification's one title line.
const TITLE_LINE_LENGTH = 40;

// ============= Ids =============

/** Whether a phone id is of a kind that names a todo or a habit. */
export const isListedId = (id: number): boolean => {
  const place = id % IDS_PER_NOTIFICATION;
  const isListed =
    place >= FIRST_LISTED_ID && place < FIRST_LISTED_ID + DAY_IDS;

  return isListed || place === TODO_PLACE;
};

// Counted on the calendar date in UTC, so a clock change doesn't shift it.
const toDayPlace = (date: string): number => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  const dayNumber = Math.floor(day.toMillis() / 86_400_000);

  return dayNumber % DAY_IDS;
};

// Today's and the next fourteen, for the first fourteen still ahead.
const timesAhead = (time: string, now: DateTime): DateTime[] => {
  const times = Array.from({ length: DAYS_AHEAD + 1 }, (_, days) => {
    const date = now.plus({ days }).toISODate()!;
    return DateTime.fromISO(`${date}T${time}`, { zone: now.zone });
  });

  return times.filter((at) => at > now).slice(0, DAYS_AHEAD);
};

// A notification of a name alone, once.
const toNameAt = (
  id: number,
  name: string,
  at: DateTime,
  extra: Rang,
): LocalNotificationSchema => {
  // The title is cut at one line; the large body shows when expanded.
  const isLong = name.length > TITLE_LINE_LENGTH;

  return {
    id,
    title: name,
    body: "",
    ...(isLong && { largeBody: name }),
    schedule: { at: at.toJSDate(), allowWhileIdle: true },
    extra,
  };
};

// ============= Name alone =============

// The plugin counts from Sunday as 1.
const toPluginWeekday = (isoDay: number): number => {
  return (isoDay % 7) + 1;
};

const toWeekly = (
  notification: JournalNotification,
  isoDay: number,
): LocalNotificationSchema => {
  const { number, time, name } = notification;
  const [hour, minute] = time.split(":").map(Number);
  const weekday = toPluginWeekday(isoDay);
  // The title is cut at one line; the large body shows when expanded.
  const isLong = name.length > TITLE_LINE_LENGTH;

  return {
    id: number * IDS_PER_NOTIFICATION + isoDay,
    title: name,
    body: "",
    ...(isLong && { largeBody: name }),
    schedule: {
      on: { weekday, hour, minute, second: 0 },
      allowWhileIdle: true,
    },
    extra: { kind: "notification", id: notification.id } satisfies Rang,
  };
};

// ============= Events and todos =============

// What one with a time says, ringing `before` minutes ahead of it.
const titleBefore = (name: string, time: string, before: number): string => {
  return before === 0 ? name : `${name}, ${formatTime(time)}`;
};

const eventPlace = (event: JournalEvent, date: string): number => {
  if (event.repeat === null) return ONCE_EVENT_PLACE;

  return REPEATING_EVENT_PLACE + toDayPlace(date);
};

// The days an event may ring for, each with when: all still ahead.
const ringsOf = (
  event: JournalEvent,
  time: string,
  before: number,
  now: DateTime,
): { date: string; at: DateTime }[] => {
  const startOn = (date: string) => {
    return DateTime.fromISO(`${date}T${time}`, { zone: now.zone });
  };
  const toRing = (date: string) => {
    return { date, at: startOn(date).minus({ minutes: before }) };
  };
  if (event.repeat === null) {
    return [toRing(event.start_date)].filter((ring) => ring.at > now);
  }

  // One day further: it can ring the day before.
  const days = Array.from({ length: DAYS_AHEAD + 2 }, (_, i) => {
    return now.plus({ days: i }).toISODate()!;
  });
  const lastRingDay = now.plus({ days: DAYS_AHEAD }).toISODate()!;

  return days
    .filter((date) => eventStartsOn(event, date))
    .map(toRing)
    .filter(({ at }) => at > now && at.toISODate()! <= lastRingDay)
    .slice(0, DAYS_AHEAD);
};

/**
 * One notification for each time still ahead that an event rings,
 * `notify_minutes` before its start: a once one's, and a repeating one's in the
 * next fourteen days. Ahead of the start, its title says the time too.
 */
export const planEvents = (
  events: JournalEvent[],
  now: DateTime,
): LocalNotificationSchema[] => {
  return events.flatMap((event) => {
    const { number, name, time, notify_minutes } = event;
    // All day never rings.
    if (notify_minutes === null || time === null) return [];
    const title = titleBefore(name, time, notify_minutes);

    return ringsOf(event, time, notify_minutes, now).map(({ date, at }) => {
      // By the event's own day: a ring the day before can't clash.
      const id = number * IDS_PER_NOTIFICATION + eventPlace(event, date);
      const rang: Rang = { kind: "event", id: event.id, day: date };
      return toNameAt(id, title, at, rang);
    });
  });
};

/** One notification for each open todo whose ring is ahead. */
export const planTasks = (
  tasks: Task[],
  now: DateTime,
): LocalNotificationSchema[] => {
  return tasks.flatMap((task) => {
    const { number, text, timing, planned_date, done_date } = task;
    const before = timing?.notify_minutes ?? null;
    if (timing === null || before === null) return [];
    if (done_date !== null || planned_date === null) return [];

    const start = DateTime.fromISO(`${planned_date}T${timing.time}`, {
      zone: now.zone,
    });
    const at = start.minus({ minutes: before });
    if (at <= now) return [];

    const id = number * IDS_PER_NOTIFICATION + TODO_PLACE;
    const title = titleBefore(oneLine(text), timing.time, before);
    return [toNameAt(id, title, at, { kind: "todo", id: task.id })];
  });
};

/**
 * One weekly notification for each day of each one with no todos or habits.
 * Not one daily notification: posting an id that is still showing is silent.
 */
export const planNameAlone = (
  list: JournalNotification[],
  habits: Habit[],
): LocalNotificationSchema[] => {
  const alone = list.filter((n) => n.notifies && !listsThings(n, habits));

  return alone.flatMap((n) => n.days.map((day) => toWeekly(n, day)));
};

// ============= Todos and habits =============

// A week not opened yet will ask for the habit's number now.
const isStillAsking = (habit: Habit, date: string): boolean => {
  if (habit.done_dates.includes(date)) return false;
  if (weekAsked(habit, date) !== undefined) return !isWeekMet(habit, date);

  return countDoneInWeek(habit.done_dates, date) < habit.times_per_week;
};

const toDayId = (number: number, date: string): number => {
  const first = number * IDS_PER_NOTIFICATION + FIRST_LISTED_ID;

  return first + toDayPlace(date);
};

const toDated = (
  notification: JournalNotification,
  tasks: Task[],
  habits: Habit[],
  at: DateTime,
): LocalNotificationSchema => {
  const { number, name, todos } = notification;
  const date = at.toISODate()!;

  const dayTasks = todos ? tasksForDay(tasks, date) : [];
  const todoNames = dayTasks.map((task) => oneLine(task.text));
  const held = notifiedHabits(notification, habits);
  const asking = held.filter((habit) => isStillAsking(habit, date));
  const habitNames = asking.map((habit) => oneLine(habit.text));
  const names = [...todoNames, ...habitNames];
  const isTitleTheOne = names.length === 1 && name === names[0];
  const shown = isTitleTheOne ? [] : names;

  const listed = shown.join(", ");
  const closed = shown.length > 1 ? `${shown.length} to do: ${listed}` : listed;

  const isLong = name.length > TITLE_LINE_LENGTH;
  const whole = isLong ? [name] : [];
  const expanded = shown.length > 0 ? shown : whole;

  return {
    id: toDayId(number, date),
    title: name,
    body: closed,
    ...(expanded.length > 0 && { largeBody: expanded.join("\n") }),
    schedule: { at: at.toJSDate(), allowWhileIdle: true },
    extra: { kind: "notification", id: notification.id } satisfies Rang,
  };
};

/**
 * One notification for each of the next fourteen days that one listing todos
 * or habits fires. Today's while its time is ahead.
 */
export const planListed = (
  list: JournalNotification[],
  tasks: Task[],
  habits: Habit[],
  now: DateTime,
): LocalNotificationSchema[] => {
  const listed = list.filter((n) => n.notifies && listsThings(n, habits));

  return listed.flatMap((notification) => {
    const ahead = timesAhead(notification.time, now);
    const firing = ahead.filter((at) => notification.days.includes(at.weekday));

    return firing.map((at) => toDated(notification, tasks, habits, at));
  });
};
