import { DateTime } from "luxon";

const MONTH_FORMAT = "yyyy-MM";
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const DAYS_PER_WEEK = 7;

export type CalendarDay = {
  // `YYYY-MM-DD`
  date: string;
  dayOfMonth: number;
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
 * The month as rows of 7 days, weeks starting Monday (ISO). The first and last
 * rows are padded with the neighbouring months' days (`inMonth: false`), so
 * the grid has 4 to 6 rows, never an empty one.
 */
export const buildMonthGrid = (month: string): CalendarDay[][] => {
  const first = monthStart(month);

  // ISO weekday: Monday is 1, Sunday is 7.
  const leadingDays = first.weekday - 1;
  const gridStart = first.minus({ days: leadingDays });
  const weekCount = Math.ceil(
    (leadingDays + first.daysInMonth!) / DAYS_PER_WEEK,
  );

  return Array.from({ length: weekCount }, (_, week) => {
    return Array.from({ length: DAYS_PER_WEEK }, (_, weekday) => {
      const day = gridStart.plus({ days: week * DAYS_PER_WEEK + weekday });

      return {
        date: day.toISODate()!,
        dayOfMonth: day.day,
        inMonth: day.month === first.month,
      };
    });
  });
};
