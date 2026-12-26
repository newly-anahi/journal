import { DateTime } from "luxon";

import type { FoundLine } from "./entrySearch";
import { weekOf } from "./habitWeek";

const MONTH_FORMAT = "yyyy-MM";
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const DAYS_PER_WEEK = 7;
// Markdown's marks for a heading or a list, then a space, and a quote's.
const LEADING_MARKS = /^\s*(?:(?:#+|[-*])(?:\s+|$)|>\s*)*/;
// Markdown's line across the page, like "---".
const RULE = /^\s*([-*])(?:\s*\1){2,}\s*$/;

export type CalendarDay = {
  // `YYYY-MM-DD`
  date: string;
  inMonth: boolean;
};

const monthStart = (month: string): DateTime => {
  return DateTime.fromISO(`${month}-01`, { zone: "utc" });
};

/** The current month as `YYYY-MM`, in the viewer's zone. */
export const currentMonth = (): string => {
  return DateTime.now().toFormat(MONTH_FORMAT);
};

/** The `?month=` value when it is a real `YYYY-MM`, otherwise `undefined`. */
export const readMonthParam = (
  param: string | null | Array<string | null> | undefined,
): string | undefined => {
  const value = [param].flat().at(0);
  if (value === undefined || value === null) return undefined;
  if (!MONTH_PATTERN.test(value)) return undefined;

  return monthStart(value).isValid ? value : undefined;
};

/** `YYYY-MM` shifted by whole months. */
export const shiftMonth = (month: string, months: number): string => {
  return monthStart(month).plus({ months }).toFormat(MONTH_FORMAT);
};

/** "November 2026" from `YYYY-MM`. */
export const formatMonthTitle = (month: string): string => {
  return monthStart(month).toFormat("MMMM yyyy");
};

/**
 * The month as rows of 7 days, weeks starting Sunday. The first and last
 * rows are padded with the neighbouring months' days (`inMonth: false`), so
 * the grid has 4 to 6 rows, never an empty one.
 */
export const buildMonthGrid = (month: string): CalendarDay[][] => {
  const first = monthStart(month);

  const sunday = weekOf(first.toISODate()!)[0]!;
  const gridStart = DateTime.fromISO(sunday, { zone: "utc" });
  const leadingDays = first.diff(gridStart, "days").days;
  const weekCount = Math.ceil(
    (leadingDays + first.daysInMonth!) / DAYS_PER_WEEK,
  );

  return Array.from({ length: weekCount }, (_, week) => {
    return Array.from({ length: DAYS_PER_WEEK }, (_, weekday) => {
      const day = gridStart.plus({ days: week * DAYS_PER_WEEK + weekday });

      return {
        date: day.toISODate()!,
        inMonth: day.month === first.month,
      };
    });
  });
};

// The diary's first line with text, its leading marks left out.
const firstLine = (body: string): string | undefined => {
  const lines = body
    .split("\n")
    .filter((line) => !RULE.test(line))
    .map((line) => line.replace(LEADING_MARKS, "").trim());

  return lines.find((line) => line !== "");
};

type Page = { entry_date: string; body: string | null };

type ListedPage<T> = { entry: T; line?: FoundLine };

// Newest first, each with its diary's first line if any.
const listPages = <T extends Page>(pages: T[]): ListedPage<T>[] => {
  const sorted = [...pages].sort((a, b) =>
    b.entry_date.localeCompare(a.entry_date),
  );

  return sorted.map((entry) => {
    const text = firstLine(entry.body ?? "");
    return text === undefined ? { entry } : { entry, line: { text } };
  });
};

/** The month's entries, newest first, each with its diary's first line if any. */
export const monthEntries = <T extends Page>(
  entries: T[],
  month: string,
): ListedPage<T>[] => {
  return listPages(entries.filter((e) => e.entry_date.startsWith(`${month}-`)));
};

/** Every entry `isMarked` picks, listed as `monthEntries` lists them. */
export const favoriteEntries = <T extends Page>(
  entries: T[],
  isMarked: (entry: T) => boolean,
): ListedPage<T>[] => {
  return listPages(entries.filter(isMarked));
};
