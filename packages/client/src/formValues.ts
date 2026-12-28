// What a form's time, ring and repeat come to. Times are "HH:mm".
import { DateTime } from "luxon";

import { formatLength } from "./dates";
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

/** "1 h 15 min", saying when it ends the next day. "" without a length. */
export const lengthLine = (time: string, end: string): string => {
  if (!isTime(time) || !isTime(end) || time === end) return "";

  const length = formatLength(lengthBetween(time, end)!);
  return end < time ? `${length}, ends the next day` : length;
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

/** "Every week", "Every 10 days", "Every 3 days after it's done". */
export const repeatWords = (
  every: number,
  unit: "day" | "week" | "month",
  isAfterDone: boolean,
): string => {
  const often = every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`;

  return isAfterDone ? `${often} after it's done` : often;
};
