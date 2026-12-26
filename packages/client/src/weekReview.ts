import { DateTime } from "luxon";

import type { Habit, Task } from "./api";
import { isWeekMet, weekAsked, weekOf } from "./habitWeek";
import { latestDay, newestFirst, oldestFirst } from "./todoGroups";

type QueryParam = string | null | Array<string | null> | undefined;

export type HabitRow = { habit: Habit; days: string[]; met: boolean };

const DAYS_AHEAD = 7;

/** The Sunday of the week `date` falls in. */
export const weekStartOf = (date: string): string => {
  return weekOf(date)[0]!;
};

/**
 * The Sunday of the week to review: the `?week=` value when it is a Sunday not
 * after this week, otherwise this week.
 */
export const reviewedWeek = (param: QueryParam, today: string): string => {
  const thisWeek = weekStartOf(today);

  // `YYYY-MM-DD` strings sort like the days they name.
  const value = [param].flat().at(0) ?? "";
  const isSunday =
    DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).weekday === 7;

  return isSunday && value <= thisWeek ? value : thisWeek;
};

/** A week's Sunday moved by whole weeks. */
export const shiftWeek = (weekStart: string, weeks: number): string => {
  const sunday = DateTime.fromISO(weekStart, { zone: "utc" });
  return sunday.plus({ weeks }).toISODate()!;
};

/**
 * The habits of one week with the days each was done: any done in it, plus the
 * active ones for the current week, else those the week asked for.
 */
export const weekHabits = (
  habits: Habit[],
  weekStart: string,
  isCurrentWeek: boolean,
): HabitRow[] => {
  const week = weekOf(weekStart);
  const rows = habits.map((habit) => {
    const days = week.filter((day) => habit.done_dates.includes(day));
    return { habit, days, met: isWeekMet(habit, weekStart) };
  });

  return rows.filter(({ habit, days }) => {
    if (days.length > 0) return true;

    return isCurrentWeek
      ? habit.active
      : weekAsked(habit, weekStart) !== undefined;
  });
};

/** The week's days up to `today`, each with the tasks done on it. */
export const weekDays = (tasks: Task[], weekStart: string, today: string) => {
  const passed = weekOf(weekStart).filter((date) => date <= today);

  return passed.map((date) => {
    const done = tasks.filter((task) => task.done_date === date);
    return { date, done: done.sort(oldestFirst) };
  });
};

/** Open tasks planned before `today`, latest first, then those with no day. */
export const waitingTasks = (tasks: Task[], today: string): Task[] => {
  const open = tasks.filter((task) => task.done_date === null);
  const gone = open.filter(
    (task) => task.planned_date !== null && task.planned_date < today,
  );
  const undated = open.filter((task) => task.planned_date === null);

  return [...gone.sort(latestDay), ...undated.sort(newestFirst)];
};

/** The seven days after `today`, each with its open tasks. */
export const daysAhead = (tasks: Task[], today: string) => {
  const start = DateTime.fromISO(today, { zone: "utc" });
  const open = tasks.filter((task) => task.done_date === null);

  return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
    const date = start.plus({ days: offset + 1 }).toISODate()!;
    const planned = open.filter((task) => task.planned_date === date);
    return { date, tasks: planned.sort(oldestFirst) };
  });
};
