import type { LocalNotificationSchema } from "@capacitor/local-notifications";

export const MAX_TEXT_LENGTH = 100;
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
// Notification ids are a Java int, and are built as reminder id * 10 + day.
const MAX_ID = 100_000_000;
// Roughly what fits on a notification's one title line.
const TITLE_LINE_LENGTH = 40;

export type Reminder = {
  id: number;
  time: string;
  text: string;
  /** ISO weekdays, Monday 1 to Sunday 7. */
  days: number[];
  on: boolean;
};

export const DEFAULT_REMINDERS: Reminder[] = [
  {
    id: 1,
    time: "23:00",
    text: "Time to journal",
    days: ALL_DAYS,
    on: false,
  },
];

export const isTime = (value: string): boolean => {
  return TIME_PATTERN.test(value);
};

const isReminder = (value: unknown): value is Reminder => {
  if (typeof value !== "object" || value === null) return false;
  const { id, time, text, days, on } = value as Record<string, unknown>;

  return (
    typeof id === "number" &&
    Number.isInteger(id) &&
    id > 0 &&
    id <= MAX_ID &&
    typeof time === "string" &&
    isTime(time) &&
    typeof text === "string" &&
    text.trim() !== "" &&
    text.length <= MAX_TEXT_LENGTH &&
    Array.isArray(days) &&
    days.length > 0 &&
    new Set(days).size === days.length &&
    days.every((day) => ALL_DAYS.includes(day)) &&
    typeof on === "boolean"
  );
};

/** Whether a stored string is a readable list of reminders. */
export const isStoredReminders = (value: string): value is string => {
  let list: unknown;
  try {
    list = JSON.parse(value);
  } catch {
    return false;
  }
  if (!Array.isArray(list) || !list.every(isReminder)) return false;

  const ids = new Set(list.map((reminder) => reminder.id));
  return ids.size === list.length;
};

// The plugin counts from Sunday as 1.
const toPluginWeekday = (isoDay: number): number => {
  return (isoDay % 7) + 1;
};

const toDayNotification = (
  reminder: Reminder,
  isoDay: number,
): LocalNotificationSchema => {
  const [hour, minute] = reminder.time.split(":").map(Number);
  const weekday = toPluginWeekday(isoDay);
  // The title is cut at one line; the large body shows when expanded.
  const isLong = reminder.text.length > TITLE_LINE_LENGTH;

  return {
    id: reminder.id * 10 + isoDay,
    title: reminder.text,
    body: "",
    ...(isLong && { largeBody: reminder.text }),
    schedule: {
      on: { weekday, hour, minute, second: 0 },
      allowWhileIdle: true,
    },
  };
};

/**
 * One weekly notification for each day of each reminder that is on.
 * Not one daily notification: posting an id that is still showing is silent.
 */
export const toNotifications = (
  reminders: Reminder[],
): LocalNotificationSchema[] => {
  const on = reminders.filter((reminder) => reminder.on);

  return on.flatMap((reminder) =>
    reminder.days.map((day) => toDayNotification(reminder, day)),
  );
};
