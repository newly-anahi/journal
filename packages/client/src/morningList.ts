import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { DateTime } from "luxon";

import type { Task } from "./api";
import { isTime } from "./reminders";
import { taskSections } from "./taskSections";

export type MorningSetting = { time: string; on: boolean };

export const DEFAULT_MORNING_SETTING: MorningSetting = {
  time: "08:00",
  on: false,
};

const MORNINGS = 7;
// One more than the mornings ahead, so today's, still showing, shares no id with them.
const ID_COUNT = MORNINGS + 1;

/** Whether a stored string is a readable setting. */
export const isStoredMorningSetting = (value: string): value is string => {
  let setting: unknown;
  try {
    setting = JSON.parse(value);
  } catch {
    return false;
  }
  if (typeof setting !== "object" || setting === null) return false;

  const { time, on } = setting as Record<string, unknown>;
  return typeof time === "string" && isTime(time) && typeof on === "boolean";
};

// Counted on the calendar date in UTC, so a clock change doesn't shift it.
const toNotificationId = (date: string): number => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  const dayNumber = Math.floor(day.toMillis() / 86_400_000);

  return (dayNumber % ID_COUNT) + 1;
};

const toMorningNotification = (
  texts: string[],
  date: string,
  at: DateTime,
): LocalNotificationSchema => {
  const noun = texts.length === 1 ? "todo" : "todos";

  return {
    id: toNotificationId(date),
    title: `${texts.length} ${noun} today`,
    body: texts.join(", "),
    largeBody: texts.join("\n"),
    schedule: { at: at.toJSDate(), allowWhileIdle: true },
  };
};

/**
 * One notification for each of the next seven mornings that has todos, today
 * included while its time is ahead. None while the setting is off.
 */
export const toMorningNotifications = (
  tasks: Task[],
  setting: MorningSetting,
  now: DateTime,
): LocalNotificationSchema[] => {
  if (!setting.on) return [];

  // Today's and the next seven, for the first seven still ahead.
  const mornings = Array.from({ length: MORNINGS + 1 }, (_, days) => {
    const date = now.plus({ days }).toISODate()!;
    const at = DateTime.fromISO(`${date}T${setting.time}`, { zone: now.zone });

    return { date, at };
  });
  const ahead = mornings.filter(({ at }) => at > now).slice(0, MORNINGS);

  return ahead.flatMap(({ date, at }) => {
    const { forThisDay } = taskSections(tasks, date);
    if (forThisDay.length === 0) return [];

    const texts = forThisDay.map((task) =>
      task.text.replace(/\r\n|[\r\n]/g, " "),
    );
    return [toMorningNotification(texts, date, at)];
  });
};
