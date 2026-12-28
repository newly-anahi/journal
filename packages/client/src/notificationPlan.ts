import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { DateTime } from "luxon";

import type { Habit, JournalEvent, Task } from "./api";
import { countDoneInWeek, isWeekMet, weekAsked } from "./habitWeek";
import { eventStartsOn } from "./journalEvents";
import {
  type JournalNotification,
  listsThings,
  notifiedHabits,
} from "./notifications";
import { oneLine } from "./oneLine";
import { tasksForDay } from "./tasksForDay";

const DAYS_AHEAD = 14;
// Twice the days ahead, so one still showing shares no id with those planned.
const DAY_IDS = 28;
const IDS_PER_NOTIFICATION = 100;
// A thing's ids are its `number * 100` plus a place.
// A notification's name alone takes its weekdays, 1 to 7.
const FIRST_LISTED_ID = 10;
// An event of its own that's once.
const ONCE_EVENT_PLACE = 0;
const HABIT_EVENT_PLACE = 40;
const TODO_PLACE = 70;
const WEEKLY_EVENT_PLACE = 72;
// Roughly what fits on a notification's one title line.
const TITLE_LINE_LENGTH = 40;

// ============= Ids =============

/** Whether a phone id is of a kind that names a todo or a habit. */
export const isListedId = (id: number): boolean => {
  const place = id % IDS_PER_NOTIFICATION;
  const isListed =
    place >= FIRST_LISTED_ID && place < FIRST_LISTED_ID + DAY_IDS;
  const isHabitEvent =
    place >= HABIT_EVENT_PLACE && place < HABIT_EVENT_PLACE + DAY_IDS;

  return isListed || isHabitEvent || place === TODO_PLACE;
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
): LocalNotificationSchema => {
  // The title is cut at one line; the large body shows when expanded.
  const isLong = name.length > TITLE_LINE_LENGTH;

  return {
    id,
    title: name,
    body: "",
    ...(isLong && { largeBody: name }),
    schedule: { at: at.toJSDate(), allowWhileIdle: true },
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
  };
};

// ============= Events and todos =============

const eventPlace = (event: JournalEvent, date: string): number => {
  if (event.habit_id !== null) return HABIT_EVENT_PLACE + toDayPlace(date);
  if (event.days === null) return ONCE_EVENT_PLACE;

  return WEEKLY_EVENT_PLACE + toDayPlace(date);
};

/**
 * One notification for each time still ahead of each event that notifies, its
 * name alone: a once one's, and a weekly one's in the next fourteen days. A
 * habit's takes the habit's name, and none rings for a stopped habit or on a
 * day it's done.
 */
export const planEvents = (
  events: JournalEvent[],
  habits: Habit[],
  now: DateTime,
): LocalNotificationSchema[] => {
  return events.flatMap((event) => {
    const { number, habit_id, start_date, time, notifies } = event;
    // All day never rings.
    if (!notifies || time === null) return [];
    const habit = habits.find((h) => h.id === habit_id);
    if (habit_id !== null && !habit?.active) return [];
    const name = habit === undefined ? event.name! : oneLine(habit.text);

    const startAt = DateTime.fromISO(`${start_date}T${time}`, {
      zone: now.zone,
    });
    const times =
      event.days === null
        ? [startAt].filter((at) => at > now)
        : timesAhead(time, now);

    return times.flatMap((at) => {
      const date = at.toISODate()!;
      const isDone = habit?.done_dates.includes(date) ?? false;
      if (isDone || !eventStartsOn(event, date)) return [];

      const id = number * IDS_PER_NOTIFICATION + eventPlace(event, date);
      return [toNameAt(id, name, at)];
    });
  });
};

/** One notification for each open todo whose time notifies and is ahead. */
export const planTasks = (
  tasks: Task[],
  now: DateTime,
): LocalNotificationSchema[] => {
  return tasks.flatMap((task) => {
    const { number, text, timing, planned_date, done_date } = task;
    if (!timing?.notifies || done_date !== null || planned_date === null) {
      return [];
    }
    const at = DateTime.fromISO(`${planned_date}T${timing.time}`, {
      zone: now.zone,
    });
    if (at <= now) return [];

    const id = number * IDS_PER_NOTIFICATION + TODO_PLACE;
    return [toNameAt(id, oneLine(text), at)];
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
