import type { Habit } from "./api";
import { formatLength, formatWeekdays } from "./dates";
import { sortHabits } from "./sort";

export const MAX_NAME_LENGTH = 100;
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
// The most the phone's list allowed an id.
const MAX_ID = 20_000_000;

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

/** One of the list the phone kept before the journal held it. */
export type PhoneNotification = Omit<NotificationFields, "notifies"> & {
  id: number;
  on: boolean;
  /** Its id in the journal, given when the move starts. */
  uuid?: string;
};

// One saved earlier has `words`, possibly blank, and neither new field.
type StoredNotification = Omit<PhoneNotification, "name" | "minutes"> & {
  name?: string;
  words?: string;
  minutes?: number | null;
};

export const isTime = (value: string): boolean => {
  return TIME_PATTERN.test(value);
};

const parseJson = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
};

// The fields that say when it fires.
const hasSlot = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) return false;
  const { id, time, days, on } = value as Record<string, unknown>;

  return (
    typeof id === "number" &&
    Number.isInteger(id) &&
    id > 0 &&
    id <= MAX_ID &&
    typeof time === "string" &&
    isTime(time) &&
    Array.isArray(days) &&
    days.length > 0 &&
    new Set(days).size === days.length &&
    days.every((day) => ALL_DAYS.includes(day)) &&
    typeof on === "boolean"
  );
};

const isMinutes = (value: unknown): boolean => {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
};

const isNotification = (value: unknown): value is StoredNotification => {
  if (!hasSlot(value)) return false;
  const { name, words, minutes, todos, habitIds } = value;
  const text = name ?? words;

  return (
    typeof text === "string" &&
    text.length <= MAX_NAME_LENGTH &&
    (minutes === undefined || minutes === null || isMinutes(minutes)) &&
    typeof todos === "boolean" &&
    Array.isArray(habitIds) &&
    habitIds.every((id) => typeof id === "string")
  );
};

const hasOwnIds = (list: Array<{ id: unknown }>): boolean => {
  const ids = new Set(list.map((item) => item.id));

  return ids.size === list.length;
};

/** Whether a stored string is a readable list of notifications. */
export const isStoredNotifications = (value: string): value is string => {
  const list = parseJson(value);

  return Array.isArray(list) && list.every(isNotification) && hasOwnIds(list);
};

/** The name a notification with none typed goes by. */
export const nameForTime = (time: string): string => {
  if (time < "12:00") return "Morning";
  return time < "17:00" ? "Afternoon" : "Evening";
};

const toNotification = (stored: StoredNotification): PhoneNotification => {
  const { id, uuid, time, days, on, todos, habitIds } = stored;
  const text = stored.name ?? stored.words ?? "";
  const name = text.trim() === "" ? nameForTime(time) : text;
  const minutes = stored.minutes ?? null;

  return { id, uuid, time, days, on, name, minutes, todos, habitIds };
};

/** The list in a string `isStoredNotifications` accepts, in today's shape. */
export const readNotifications = (value: string): PhoneNotification[] => {
  return (JSON.parse(value) as StoredNotification[]).map(toNotification);
};

// ============= Reading =============

export const sortByTime = (
  list: JournalNotification[],
): JournalNotification[] => {
  return [...list].sort(
    (a, b) => a.time.localeCompare(b.time) || a.number - b.number,
  );
};

/** "08:00, 30 min, every day". */
export const scheduleOf = (notification: JournalNotification): string => {
  const { time, minutes, days } = notification;
  const length = minutes === null ? [] : [formatLength(minutes)];
  const on = days.length === 7 ? "every day" : formatWeekdays(days);

  return [time, ...length, on].join(", ");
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
 * `held` with `habitId` added or taken out, and deleted habits dropped.
 * A `habitId` that isn't an active habit is neither added nor taken out.
 */
export const flippedHabitIds = (
  held: string[],
  habits: Habit[],
  habitId: string,
): string[] => {
  const kept = held.filter((id) => habits.some((h) => h.id === id));
  const isActive = habits.some((h) => h.id === habitId && h.active);
  if (!isActive) return kept;

  return kept.includes(habitId)
    ? kept.filter((id) => id !== habitId)
    : [...kept, habitId];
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
