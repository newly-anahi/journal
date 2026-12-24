import { DateTime } from "luxon";

const DAYS_PER_WEEK = 7;

/** The `YYYY-MM-DD` days, Monday to Sunday, of the week `date` falls in. */
export const weekOf = (date: string): string[] => {
  // ISO week: starts on Monday.
  const monday = DateTime.fromISO(date, { zone: "utc" }).startOf("week");

  return Array.from({ length: DAYS_PER_WEEK }, (_, offset) => {
    const day = monday.plus({ days: offset });
    return day.toISODate()!;
  });
};

/** How many days of `date`'s week are in `doneDates`. */
export const countDoneInWeek = (doneDates: string[], date: string): number => {
  const week = weekOf(date);

  return week.filter((day) => doneDates.includes(day)).length;
};
