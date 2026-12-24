import { DateTime } from "luxon";

export type PastDay = { date: string; label: string };

const yearsAgo = (years: number): string => {
  return years === 1 ? "a year ago" : `${years} years ago`;
};

/**
 * The days of `entryDates` exactly one month before `date`, and on its month and
 * day in earlier years, newest first. The exact day only: March 31 has no month
 * ago, and February 29 matches only February 29.
 */
export const onThisDay = (entryDates: string[], date: string): PastDay[] => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  // A shorter month clamps to its last day, which is not the same day.
  const monthBefore = day.minus({ months: 1 });
  const monthAgo =
    monthBefore.day === day.day ? monthBefore.toISODate() : undefined;

  const matches = entryDates.flatMap((entryDate) => {
    if (entryDate === monthAgo) {
      return [{ date: entryDate, label: "a month ago" }];
    }

    const entryDay = DateTime.fromISO(entryDate, { zone: "utc" });
    const sameDay = entryDay.month === day.month && entryDay.day === day.day;
    if (!sameDay || entryDay.year >= day.year) return [];

    return [{ date: entryDate, label: yearsAgo(day.year - entryDay.year) }];
  });

  return matches.sort((a, b) => b.date.localeCompare(a.date));
};
