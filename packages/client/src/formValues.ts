// What a form's time, ring and repeat come to. Times are "HH:mm".
import { DateTime } from "luxon";

import { formatLength, formatWeekdays } from "./dates";
import { lengthBetween } from "./notificationEnd";
import { isTime } from "./notifications";

/** How long before the start a ring can be picked, in minutes. */
const NOTIFY_BEFORE = [0, 5, 10, 15, 30, 60, 24 * 60];

/** Where an unset start begins: the next quarter hour, 11:45 PM at the latest. */
export const nextQuarterHour = (minutesGone: number): string => {
  const next = (Math.floor(minutesGone / 15) + 1) * 15;
  const start = Math.min(next, 23 * 60 + 45);

  const hours = String(Math.floor(start / 60)).padStart(2, "0");
  const rest = String(start % 60).padStart(2, "0");

  return `${hours}:${rest}`;
};

/** "7 h, ends the next day" for an end before the start, else "". */
export const nextDayLine = (time: string, end: string): string => {
  if (!isTime(time) || !isTime(end) || end >= time) return "";

  return `${formatLength(lengthBetween(time, end)!)}, ends the next day`;
};

/** "At start", "10 minutes before", "1 hour before" or "1 day before". */
export const notifyWords = (before: number): string => {
  if (before === 0) return "At start";
  if (before === 24 * 60) return "1 day before";
  if (before === 60) return "1 hour before";
  if (before % 60 === 0) return `${before / 60} hours before`;

  return before === 1 ? "1 minute before" : `${before} minutes before`;
};

/** The rings to pick from, `kept` among them when it's none of the usual. */
export const notifyChoices = (kept: number | null) => {
  const extra = kept === null || NOTIFY_BEFORE.includes(kept) ? [] : [kept];
  const all = [...NOTIFY_BEFORE, ...extra].sort((a, b) => a - b);

  return all.map((value) => ({ value, label: notifyWords(value) }));
};

/** Whether the moment to ring is gone, so it never will. */
export const isRingPast = (
  date: string,
  time: string,
  before: number,
  now: DateTime,
): boolean => {
  const start = DateTime.fromISO(`${date}T${time}`, { zone: now.zone });

  return start.minus({ minutes: before }) <= now;
};

/** Whether `typed` is a whole number from 1 to 999. */
export const isCount = (typed: string): boolean => {
  const value = typed.trim();

  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 999;
};

/** "Every week", "Every 10 days", "Every 3 days after it's done". */
export const repeatWords = (
  every: number,
  unit: "day" | "week" | "month" | "year",
  isAfterDone: boolean,
): string => {
  const often = every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`;

  return isAfterDone ? `${often} after it's done` : often;
};

/** A repeat by the week names its days after how often. */
export const weeklyWords = (every: number, days: number[]): string => {
  const often = repeatWords(every, "week", false);
  if (days.length === 0) return often;

  const named = days.length === 7 ? "every day" : formatWeekdays(days);
  return `${often} on ${named}`;
};
