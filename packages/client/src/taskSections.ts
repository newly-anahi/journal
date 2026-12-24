import { DateTime } from "luxon";

import type { Task } from "./api";

// An unfinished task follows along this many days, then drops back to Anytime:
// after a break, nobody should come back to a pile of old tasks.
// One week with its planned day, so "from Mon" never shows on a Monday.
export const CARRY_OVER_DAYS = 6;

/**
 * The lists one day shows, out of all tasks. Every open task is in exactly one
 * of `forThisDay`, `anytime` and `later`. A task done on another day is in none.
 */
export const taskSections = (tasks: Task[], date: string) => {
  const shownDay = DateTime.fromISO(date, { zone: "utc" });
  const earliest = shownDay.minus({ days: CARRY_OVER_DAYS }).toISODate()!;

  const forThisDay: Task[] = [];
  const anytime: Task[] = [];
  const later: Task[] = [];
  const doneThisDay: Task[] = [];

  // `YYYY-MM-DD` strings sort and compare like the days they name.
  for (const task of tasks) {
    const planned = task.planned_date;

    if (task.done_date !== null) {
      if (task.done_date === date) doneThisDay.push(task);
    } else if (planned === null || planned < earliest) {
      anytime.push(task);
    } else if (planned <= date) {
      forThisDay.push(task);
    } else {
      later.push(task);
    }
  }

  // The shown day first, then the most recently planned.
  forThisDay.sort((a, b) => b.planned_date!.localeCompare(a.planned_date!));
  later.sort((a, b) => a.planned_date!.localeCompare(b.planned_date!));

  return { forThisDay, anytime, later, doneThisDay };
};
