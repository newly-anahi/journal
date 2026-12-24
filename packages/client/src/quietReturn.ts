import { DateTime } from "luxon";

import type { Habit } from "./api";

const AWAY_DAYS = 3;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** What this phone remembers, all `YYYY-MM-DD` days. */
export type QuietState = {
  openedOn: string | null;
  /** The day the quiet screen is on, `null` once dismissed. */
  quietOn: string | null;
  /** The day its step was done. */
  doneOn: string | null;
};

export const NEVER_OPENED: QuietState = {
  openedOn: null,
  quietOn: null,
  doneOn: null,
};

const isDay = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;

  return DateTime.fromISO(value, { zone: "utc" }).isValid;
};

/** Whether a stored string is a readable quiet state. */
export const isStoredQuietState = (value: string): value is string => {
  let state: unknown;
  try {
    state = JSON.parse(value);
  } catch {
    return false;
  }
  if (typeof state !== "object" || state === null) return false;
  const { openedOn, quietOn, doneOn } = state as Record<string, unknown>;

  return isDay(openedOn) && isDay(quietOn) && isDay(doneOn);
};

// Negative when `from` is after `to`, as after a clock change.
const daysBetween = (from: string, to: string): number => {
  const start = DateTime.fromISO(from, { zone: "utc" });
  const end = DateTime.fromISO(to, { zone: "utc" });

  return end.diff(start, "days").days;
};

/** The state after opening the app on `today`, and whether that shows the quiet screen. */
export const openOn = (state: QuietState, today: string) => {
  const isReturn =
    state.openedOn !== null && daysBetween(state.openedOn, today) >= AWAY_DAYS;
  const quiet = isReturn || state.quietOn === today;

  const next: QuietState = {
    ...state,
    openedOn: today,
    quietOn: quiet ? today : null,
  };

  return { next, quiet };
};

export const dismissQuiet = (state: QuietState): QuietState => {
  return { ...state, quietOn: null };
};

/** The first habit with a minimum that isn't ticked on `today`. */
export const stepHabit = (
  habits: Habit[],
  today: string,
): Habit | undefined => {
  return habits.find(
    (habit) => habit.minimum !== null && !habit.done_dates.includes(today),
  );
};
