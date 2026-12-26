import type { Habit } from "./api";
import { sortHabits } from "./sort";

export const MAX_WORDS_LENGTH = 100;
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
// Android ids are a Java int, built as notification id * 100 and more.
const MAX_ID = 20_000_000;
// The old morning list's time, until changed.
const MORNING_DEFAULT_TIME = "08:00";

export type JournalNotification = {
  id: number;
  time: string;
  /** ISO weekdays, Monday 1 to Sunday 7. */
  days: number[];
  on: boolean;
  words: string;
  todos: boolean;
  /** Never the habits' names: those aren't kept on the phone. */
  habitIds: string[];
};

/** One as edited: a new one has no id yet. */
export type NotificationDraft = Omit<JournalNotification, "id"> & {
  id?: number;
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

// The fields an old reminder and a notification share.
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

const isNotification = (value: unknown): value is JournalNotification => {
  if (!hasSlot(value)) return false;
  const { words, todos, habitIds } = value;

  return (
    typeof words === "string" &&
    words.length <= MAX_WORDS_LENGTH &&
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

/** Whether it lists todos or habits, so what it says changes by the day. */
export const listsThings = (notification: JournalNotification): boolean => {
  return notification.todos || notification.habitIds.length > 0;
};

// ============= Reading =============

export const sortByTime = (
  list: JournalNotification[],
): JournalNotification[] => {
  return [...list].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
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

/** When the habit notifies, by the notifications that are on. */
export const habitTimes = (
  list: JournalNotification[],
  habitId: string,
): string[] => {
  const holding = list.filter((n) => n.on && n.habitIds.includes(habitId));
  const times = sortByTime(holding).map((n) => n.time);

  return [...new Set(times)];
};

// ============= Editing =============

const isEmpty = (notification: JournalNotification): boolean => {
  return notification.words === "" && !listsThings(notification);
};

// One that loses its last thing goes.
const withoutFrom = (
  notification: JournalNotification,
  habitId: string,
): JournalNotification[] => {
  if (!notification.habitIds.includes(habitId)) return [notification];

  const habitIds = notification.habitIds.filter((id) => id !== habitId);
  const next = { ...notification, habitIds };

  return isEmpty(next) ? [] : [next];
};

export const withSaved = (
  list: JournalNotification[],
  draft: NotificationDraft,
): JournalNotification[] => {
  const highest = Math.max(0, ...list.map((n) => n.id));
  const id = draft.id ?? highest + 1;
  const saved = { ...draft, id };

  if (draft.id === undefined) return [...list, saved];
  return list.map((n) => (n.id === id ? saved : n));
};

export const withoutHabit = (
  list: JournalNotification[],
  habitId: string,
): JournalNotification[] => {
  return list.flatMap((n) => withoutFrom(n, habitId));
};

/**
 * The habit in exactly the notifications in `chosen`. `time` also makes one on
 * every day holding only this habit.
 */
export const withHabit = (
  list: JournalNotification[],
  habitId: string,
  chosen: number[],
  time: string | null,
): JournalNotification[] => {
  const next = list.flatMap((n) => {
    if (!chosen.includes(n.id)) return withoutFrom(n, habitId);
    if (n.habitIds.includes(habitId)) return [n];

    return [{ ...n, habitIds: [...n.habitIds, habitId] }];
  });
  if (time === null) return next;

  return withSaved(next, {
    time,
    days: ALL_DAYS,
    on: true,
    words: "",
    todos: false,
    habitIds: [habitId],
  });
};

// ============= The two old keys =============

type OldReminder = {
  id: number;
  time: string;
  text: string;
  days: number[];
  on: boolean;
};
type OldMorning = { time: string; on: boolean };

const isOldReminder = (value: unknown): value is OldReminder => {
  if (!hasSlot(value)) return false;
  const { text } = value;

  return (
    typeof text === "string" &&
    text.trim() !== "" &&
    text.length <= MAX_WORDS_LENGTH
  );
};

// The app's own example, never touched.
const isExample = (reminder: OldReminder): boolean => {
  return (
    reminder.id === 1 &&
    reminder.time === "23:00" &&
    reminder.text === "Time to journal" &&
    reminder.days.length === ALL_DAYS.length &&
    !reminder.on
  );
};

const readReminders = (stored: string | null): OldReminder[] => {
  const list = stored === null ? undefined : parseJson(stored);
  if (!Array.isArray(list) || !list.every(isOldReminder)) return [];

  return hasOwnIds(list) ? list : [];
};

const readMorning = (stored: string | null): OldMorning | null => {
  const setting = stored === null ? undefined : parseJson(stored);
  if (typeof setting !== "object" || setting === null) return null;

  const { time, on } = setting as Record<string, unknown>;
  if (typeof time !== "string" || !isTime(time)) return null;

  return typeof on === "boolean" ? { time, on } : null;
};

/** The list made from the stored reminders and morning list, null for no key. */
export const fromOldKeys = (
  reminders: string | null,
  morning: string | null,
): JournalNotification[] => {
  const kept = readReminders(reminders).filter((r) => !isExample(r));
  const list: JournalNotification[] = kept.map((reminder) => ({
    id: reminder.id,
    time: reminder.time,
    days: reminder.days,
    on: reminder.on,
    words: reminder.text,
    todos: false,
    habitIds: [],
  }));

  const setting = readMorning(morning);
  if (setting === null) return list;
  // The app wrote its default on its own, so the key alone says nothing.
  if (!setting.on && setting.time === MORNING_DEFAULT_TIME) return list;

  return withSaved(list, {
    time: setting.time,
    days: ALL_DAYS,
    on: setting.on,
    words: "",
    todos: true,
    habitIds: [],
  });
};
