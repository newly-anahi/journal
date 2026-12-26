import { DateTime } from "luxon";

import type { Task } from "./api";

// An unfinished task follows along this many days, then drops off:
// after a break, nobody should come back to a pile of old tasks.
// One week with its planned day, so "from Mon" never shows on a Monday.
export const CARRY_OVER_DAYS = 6;

/**
 * The open tasks planned on `date` or carried over to it, the shown day first,
 * then the most recently planned.
 */
export const tasksForDay = (tasks: Task[], date: string) => {
  const shownDay = DateTime.fromISO(date, { zone: "utc" });
  const earliest = shownDay.minus({ days: CARRY_OVER_DAYS }).toISODate()!;

  // `YYYY-MM-DD` strings sort and compare like the days they name.
  const open = tasks.filter((task) => {
    const planned = task.planned_date;

    return (
      task.done_date === null &&
      planned !== null &&
      planned >= earliest &&
      planned <= date
    );
  });

  return open.sort((a, b) => b.planned_date!.localeCompare(a.planned_date!));
};
