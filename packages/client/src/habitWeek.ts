import { DateTime } from "luxon";

import type { Habit } from "./api";

const DAYS_PER_WEEK = 7;
const SHOWN_WEEKS = 12;

type Asked = Pick<Habit, "done_dates" | "weeks">;

/**
 * How a day or a week of a habit is drawn. For a week, `empty` is asked for
 * with nothing done, `none` neither. `coming` is a day still to come.
 */
export type SlotState = "met" | "partial" | "empty" | "coming" | "none";

/** The `YYYY-MM-DD` days, Sunday to Saturday, of the week `date` falls in. */
export const weekOf = (date: string): string[] => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  // Not luxon's `startOf("week")`, which is Monday.
  const sunday = day.minus({ days: day.weekday % 7 });

  return Array.from({ length: DAYS_PER_WEEK }, (_, offset) => {
    return sunday.plus({ days: offset }).toISODate()!;
  });
};

/** How many days of `date`'s week are in `doneDates`. */
export const countDoneInWeek = (doneDates: string[], date: string): number => {
  const week = weekOf(date);

  return week.filter((day) => doneDates.includes(day)).length;
};

/** The number `date`'s week asked of the habit, undefined when it asked none. */
export const weekAsked = (habit: Asked, date: string): number | undefined => {
  const start = weekOf(date)[0];

  return habit.weeks.find((w) => w.start_date === start)?.times_per_week;
};

/** Whether the days done in `date`'s week reach that week's own number. */
export const isWeekMet = (habit: Asked, date: string): boolean => {
  const asked = weekAsked(habit, date);

  return (
    asked !== undefined && countDoneInWeek(habit.done_dates, date) >= asked
  );
};

const weekState = (habit: Asked, date: string): SlotState => {
  if (isWeekMet(habit, date)) return "met";
  if (countDoneInWeek(habit.done_dates, date) > 0) return "partial";

  return weekAsked(habit, date) === undefined ? "none" : "empty";
};

/**
 * The twelve weeks up to `today`'s, oldest first. `asked` counts those that
 * asked for the habit, this week only once met, and `met` the met ones.
 */
export const habitWeeks = (habit: Asked, today: string) => {
  const thisStart = weekOf(today)[0]!;
  const sunday = DateTime.fromISO(thisStart, { zone: "utc" });
  const weeks = Array.from({ length: SHOWN_WEEKS }, (_, index) => {
    const ago = SHOWN_WEEKS - 1 - index;
    const start = sunday.minus({ weeks: ago }).toISODate()!;
    return { start, state: weekState(habit, start) };
  });

  const counted = weeks.filter(
    ({ start, state }) =>
      weekAsked(habit, start) !== undefined &&
      (start !== thisStart || state === "met"),
  );
  const met = counted.filter(({ state }) => state === "met").length;

  return { weeks, met, asked: counted.length };
};
