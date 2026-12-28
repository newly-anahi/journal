import type { Habit } from "./api";
import { formatLength, formatTime, formatWeekdays } from "./dates";
import { sortHabits } from "./sort";

export const MAX_NAME_LENGTH = 100;
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export type JournalNotification = {
  id: string;
  /** What Android's ids are made from: a Java int, as number * 100 and more. */
  number: number;
  time: string;
  /** ISO weekdays, Monday 1 to Sunday 7. */
  days: number[];
  /** Whether the phone rings. */
  notifies: boolean;
  /** Never blank. */
  name: string;
  /** How long its calendar event runs, null for unset. */
  minutes: number | null;
  todos: boolean;
  habitIds: string[];
};

/** What one is saved with: the server makes `number`. */
export type NotificationFields = Omit<JournalNotification, "id" | "number">;

export const isTime = (value: string): boolean => {
  return TIME_PATTERN.test(value);
};

/** The name a notification with none typed goes by. */
export const nameForTime = (time: string): string => {
  if (time < "12:00") return "Morning";
  return time < "17:00" ? "Afternoon" : "Evening";
};

// ============= Reading =============

export const sortByTime = (
  list: JournalNotification[],
): JournalNotification[] => {
  return [...list].sort(
    (a, b) => a.time.localeCompare(b.time) || a.number - b.number,
  );
};

/** "8:00 AM, 30 min, every day". */
export const scheduleOf = (notification: JournalNotification): string => {
  const { time, minutes, days } = notification;
  const length = minutes === null ? [] : [formatLength(minutes)];
  const on = days.length === 7 ? "every day" : formatWeekdays(days);

  return [formatTime(time), ...length, on].join(", ");
};

/** The habits it reminds of, as Lists orders them: no stopped or deleted one. */
export const notifiedHabits = (
  notification: JournalNotification,
  habits: Habit[],
): Habit[] => {
  const held = habits.filter(
    (habit) => habit.active && notification.habitIds.includes(habit.id),
  );

  return sortHabits(held);
};

/** Whether it lists todos or habits, so what it says changes by the day. */
export const listsThings = (
  notification: JournalNotification,
  habits: Habit[],
): boolean => {
  return notification.todos || notifiedHabits(notification, habits).length > 0;
};

/** The notifications that hold the habit, silent ones too. */
export const habitNotifications = (
  list: JournalNotification[],
  habitId: string,
): JournalNotification[] => {
  return sortByTime(list.filter((n) => n.habitIds.includes(habitId)));
};

// ============= Editing =============

const withoutFrom = (
  notification: JournalNotification,
  habitId: string,
): JournalNotification => {
  if (!notification.habitIds.includes(habitId)) return notification;

  const habitIds = notification.habitIds.filter((id) => id !== habitId);

  return { ...notification, habitIds };
};

/** The list with `saved` in place of the one with its id, or added. */
export const withSaved = (
  list: JournalNotification[],
  saved: JournalNotification,
): JournalNotification[] => {
  const isListed = list.some((n) => n.id === saved.id);

  if (!isListed) return [...list, saved];
  return list.map((n) => (n.id === saved.id ? saved : n));
};

/**
 * `held` with `habitId` in it when `isOn`, else out, and deleted habits dropped.
 * A `habitId` that isn't an active habit is neither added nor taken out.
 */
export const switchedHabitIds = (
  held: string[],
  habits: Habit[],
  habitId: string,
  isOn: boolean,
): string[] => {
  const kept = held.filter((id) => habits.some((h) => h.id === id));
  const isActive = habits.some((h) => h.id === habitId && h.active);
  if (!isActive || kept.includes(habitId) === isOn) return kept;

  return isOn ? [...kept, habitId] : kept.filter((id) => id !== habitId);
};

/** The habit in exactly the notifications in `chosen`. */
export const withHabit = (
  list: JournalNotification[],
  habitId: string,
  chosen: string[],
): JournalNotification[] => {
  return list.map((n) => {
    if (!chosen.includes(n.id)) return withoutFrom(n, habitId);
    if (n.habitIds.includes(habitId)) return n;

    return { ...n, habitIds: [...n.habitIds, habitId] };
  });
};

/** The fields of `now` that differ from `before`'s: what a save sends. */
export const notificationChanges = (
  before: NotificationFields,
  now: NotificationFields,
): Partial<NotificationFields> => {
  const changed = Object.entries(now).filter(([key, value]) => {
    const old = before[key as keyof NotificationFields];
    return JSON.stringify(value) !== JSON.stringify(old);
  });

  return Object.fromEntries(changed);
};
