import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { DateTime } from "luxon";

import type { Habit, JournalEvent, Task } from "./api";
import { countDoneInWeek, isWeekMet, weekAsked } from "./habitWeek";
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
// Above the weekdays, which a name alone uses.
const FIRST_LISTED_ID = 10;
// Roughly what fits on a notification's one title line.
const TITLE_LINE_LENGTH = 40;

// ============= Ids =============

/** Whether a phone id is of the kind that lists todos or habits. */
export const isListedId = (id: number): boolean => {
  return id % IDS_PER_NOTIFICATION >= FIRST_LISTED_ID;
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

/**
 * One notification for each event still ahead that notifies, its name alone.
 * Its id is the `number * 100` no notification uses.
 */
export const planEvents = (
  events: JournalEvent[],
  now: DateTime,
): LocalNotificationSchema[] => {
  return events.flatMap((event): LocalNotificationSchema[] => {
    const { number, name, start_date, time, notifies } = event;
    // All day never rings. A habit's has no name, and none is made yet.
    if (!notifies || name === null || time === null) return [];
    const at = DateTime.fromISO(`${start_date}T${time}`, { zone: now.zone });
    if (at <= now) return [];

    const isLong = name.length > TITLE_LINE_LENGTH;

    return [
      {
        id: number * IDS_PER_NOTIFICATION,
        title: name,
        body: "",
        ...(isLong && { largeBody: name }),
        schedule: { at: at.toJSDate(), allowWhileIdle: true },
      },
    ];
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

// Counted on the calendar date in UTC, so a clock change doesn't shift it.
const toDayId = (number: number, date: string): number => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  const dayNumber = Math.floor(day.toMillis() / 86_400_000);
  const first = number * IDS_PER_NOTIFICATION + FIRST_LISTED_ID;

  return first + (dayNumber % DAY_IDS);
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

  const isLong = name.length > TITLE_LINE_LENGTH;
  const whole = isLong ? [name] : [];
  const expanded = shown.length > 0 ? shown : whole;

  return {
    id: toDayId(number, date),
    title: name,
    body: shown.join(", "),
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
    // Today and the next fourteen, for the first fourteen still ahead.
    const times = Array.from({ length: DAYS_AHEAD + 1 }, (_, days) => {
      const date = now.plus({ days }).toISODate()!;
      return DateTime.fromISO(`${date}T${notification.time}`, {
        zone: now.zone,
      });
    });
    const ahead = times.filter((at) => at > now).slice(0, DAYS_AHEAD);
    const firing = ahead.filter((at) => notification.days.includes(at.weekday));

    return firing.map((at) => toDated(notification, tasks, habits, at));
  });
};
