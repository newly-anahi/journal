import { DateTime } from "luxon";

import type { Habit, Task } from "./api";
import { weekAsked, weekOf } from "./habitWeek";
import { oldestFirst } from "./todoGroups";

type QueryParam = string | null | Array<string | null> | undefined;

export type HabitRow = { habit: Habit; days: string[] };

const DAYS_AHEAD = 7;

/** The Monday of the week `date` falls in. */
export const weekStartOf = (date: string): string => {
  return weekOf(date)[0]!;
};

/**
 * The Monday of the week to review: the `?week=` value when it is a Monday not
 * after this week, otherwise this week.
 */
export const reviewedWeek = (param: QueryParam, today: string): string => {
  const thisWeek = weekStartOf(today);

  // `YYYY-MM-DD` strings sort like the days they name.
  const value = [param].flat().at(0) ?? "";
  const isMonday =
    DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).weekday === 1;

  return isMonday && value <= thisWeek ? value : thisWeek;
};

/** A week's Monday moved by whole weeks. */
export const shiftWeek = (weekStart: string, weeks: number): string => {
  const monday = DateTime.fromISO(weekStart, { zone: "utc" });
  return monday.plus({ weeks }).toISODate()!;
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
    return { habit, days };
  });

  return rows.filter(({ habit, days }) => {
    if (days.length > 0) return true;

    return isCurrentWeek
      ? habit.active
      : weekAsked(habit, weekStart) !== undefined;
  });
};

/** The tasks done in the week, in the order they were done. */
export const weekDoneTasks = (tasks: Task[], weekStart: string): Task[] => {
  const week = weekOf(weekStart);
  const done = tasks.filter(
    (task) => task.done_date !== null && week.includes(task.done_date),
  );

  return done.sort((a, b) => a.done_date!.localeCompare(b.done_date!));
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
