import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { DateTime } from "luxon";

import type { Habit, Task } from "./api";
import { countDoneInWeek, isWeekMet, weekAsked } from "./habitWeek";
import {
  type JournalNotification,
  listsThings,
  notifiedHabits,
} from "./notifications";
import { taskSections } from "./taskSections";

const DAYS_AHEAD = 14;
// Twice the days ahead, so one still showing shares no id with those planned.
const DAY_IDS = 28;
const IDS_PER_NOTIFICATION = 100;
// Above the weekdays, which words alone use.
const FIRST_LISTED_ID = 10;
// Roughly what fits on a notification's one title line.
const TITLE_LINE_LENGTH = 40;

// ============= Ids =============

/** Whether a phone id is of the kind that lists todos or habits. */
export const isListedId = (id: number): boolean => {
  return id % IDS_PER_NOTIFICATION >= FIRST_LISTED_ID;
};

/** Which notification a phone id belongs to. */
export const notificationIdOf = (id: number): number => {
  return Math.floor(id / IDS_PER_NOTIFICATION);
};

// ============= Words alone =============

// The plugin counts from Sunday as 1.
const toPluginWeekday = (isoDay: number): number => {
  return (isoDay % 7) + 1;
};

const toWeekly = (
  notification: JournalNotification,
  isoDay: number,
): LocalNotificationSchema => {
  const { id, time, words } = notification;
  const [hour, minute] = time.split(":").map(Number);
  const weekday = toPluginWeekday(isoDay);
  // The title is cut at one line; the large body shows when expanded.
  const isLong = words.length > TITLE_LINE_LENGTH;

  return {
    id: id * IDS_PER_NOTIFICATION + isoDay,
    title: words,
    body: "",
    ...(isLong && { largeBody: words }),
    schedule: {
      on: { weekday, hour, minute, second: 0 },
      allowWhileIdle: true,
    },
  };
};

/**
 * One weekly notification for each day of each one that is words alone.
 * Not one daily notification: posting an id that is still showing is silent.
 */
export const planWords = (
  list: JournalNotification[],
): LocalNotificationSchema[] => {
  const wordsAlone = list.filter(
    (n) => n.on && !listsThings(n) && n.words !== "",
  );

  return wordsAlone.flatMap((n) => n.days.map((day) => toWeekly(n, day)));
};

// ============= Todos and habits =============

// A week not opened yet will ask for the habit's number now.
const isStillAsking = (habit: Habit, date: string): boolean => {
  if (habit.done_dates.includes(date)) return false;
  if (weekAsked(habit, date) !== undefined) return !isWeekMet(habit, date);

  return countDoneInWeek(habit.done_dates, date) < habit.times_per_week;
};

// Counted on the calendar date in UTC, so a clock change doesn't shift it.
const toDayId = (notificationId: number, date: string): number => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  const dayNumber = Math.floor(day.toMillis() / 86_400_000);
  const first = notificationId * IDS_PER_NOTIFICATION + FIRST_LISTED_ID;

  return first + (dayNumber % DAY_IDS);
};

const counted = (count: number, noun: string): string[] => {
  if (count === 0) return [];

  return [`${count} ${noun}${count === 1 ? "" : "s"}`];
};

const oneLine = (text: string): string => {
  return text.replace(/\r\n|[\r\n]/g, " ");
};

// None when there's nothing to list and no words.
const toDated = (
  notification: JournalNotification,
  tasks: Task[],
  habits: Habit[],
  at: DateTime,
): LocalNotificationSchema[] => {
  const { id, words, todos } = notification;
  const date = at.toISODate()!;

  const dayTasks = todos ? taskSections(tasks, date).forThisDay : [];
  const todoNames = dayTasks.map((task) => oneLine(task.text));
  const asking = notifiedHabits(notification, habits).filter((habit) =>
    isStillAsking(habit, date),
  );
  const habitNames = asking.map((habit) => oneLine(habit.text));
  const names = [...todoNames, ...habitNames];
  if (names.length === 0 && words === "") return [];

  const counts = [
    ...counted(todoNames.length, "todo"),
    ...counted(habitNames.length, "habit"),
  ];
  const summary = names.length === 1 ? names[0]! : counts.join(", ");
  const title = words === "" ? summary : words;
  const isTitleTheName = names.length === 1 && title === names[0];
  const shown = isTitleTheName ? [] : names;

  const isLong = title.length > TITLE_LINE_LENGTH;
  const whole = isLong ? [title] : [];
  const expanded = shown.length > 0 ? shown : whole;

  return [
    {
      id: toDayId(id, date),
      title,
      body: shown.join(", "),
      ...(expanded.length > 0 && { largeBody: expanded.join("\n") }),
      schedule: { at: at.toJSDate(), allowWhileIdle: true },
    },
  ];
};

/**
 * One notification for each of the next fourteen days that one listing todos
 * or habits fires and has something to say. Today's while its time is ahead.
 */
export const planListed = (
  list: JournalNotification[],
  tasks: Task[],
  habits: Habit[],
  now: DateTime,
): LocalNotificationSchema[] => {
  const listed = list.filter((n) => n.on && listsThings(n));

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

    return firing.flatMap((at) => toDated(notification, tasks, habits, at));
  });
};
