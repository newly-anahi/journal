import type { DateTime } from "luxon";

const DURATION_KEYS = { day: "days", week: "weeks", month: "months" } as const;

export type RepeatUnit = keyof typeof DURATION_KEYS;

type Repeat = {
  every: number;
  unit: RepeatUnit;
  /** The fixed date just done, null to count from the day it was done. */
  on: DateTime | null;
  /** The day of the month a fixed monthly repeat aims for. */
  monthDay: number | null;
};

/**
 * The date of the todo after one done on `doneDate`.
 * A fixed repeat gives its first later date that is after `doneDate`.
 */
export const nextRepeatDate = (
  repeat: Repeat,
  doneDate: DateTime,
): DateTime => {
  const { every, unit, on, monthDay } = repeat;
  const stepsFrom = (from: DateTime, steps: number): DateTime => {
    return from.plus({ [DURATION_KEYS[unit]]: every * steps });
  };

  if (on === null) return stepsFrom(doneDate, 1);

  // Counted from `on` each time, so a short month doesn't shift later ones.
  const fixedDate = (steps: number): DateTime => {
    const date = stepsFrom(on, steps);
    if (monthDay === null) return date;

    return date.set({ day: Math.min(monthDay, date.daysInMonth!) });
  };

  let steps = 1;
  while (fixedDate(steps).toMillis() <= doneDate.toMillis()) {
    steps++;
  }

  return fixedDate(steps);
};
