import { DateTime } from "luxon";

import { type EventSlot, insertWeeklyEvent } from "./shell";

/** When the event is held: a time of day, its minutes and ISO weekdays. */
export type EventTimes = { time: string; minutes: number; days: number[] };

// Starts on the next of its days at that time, in this device's zone.
const toSlot = (times: EventTimes, now: DateTime): EventSlot => {
  const [hour, minute] = times.time.split(":").map(Number);
  const nextWeek = Array.from({ length: 8 }, (_, ahead) => {
    const day = now.plus({ days: ahead });

    return day.set({ hour, minute, second: 0, millisecond: 0 });
  });
  const first = nextWeek.find(
    (at) => at > now && times.days.includes(at.weekday),
  )!;

  return { start: first.toMillis(), minutes: times.minutes, days: times.days };
};

/**
 * Opens the phone's calendar app on a new weekly event named `title`. Only in
 * the Android app. `times` needs at least one day.
 */
export const blockTime = async (
  title: string,
  times: EventTimes,
): Promise<void> => {
  const slot = toSlot(times, DateTime.now());

  await insertWeeklyEvent(title, slot);
};
