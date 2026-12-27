import { DateTime } from "luxon";

import type { Habit, Task } from "./api";
import { doneOn, todosAhead } from "./dayTodos";
import { weekAsked, weekOf } from "./habitWeek";

type QueryParam = string | null | Array<string | null> | undefined;

export type HabitRow = { habit: Habit; days: string[] };

/** The Sunday of the week `date` falls in. */
export const weekStartOf = (date: string): string => {
  return weekOf(date)[0]!;
};

/**
 * The Sunday of the week to show: the `?week=` value when it is a Sunday, one
 * to come too, otherwise this week.
 */
export const reviewedWeek = (param: QueryParam, today: string): string => {
  const value = [param].flat().at(0) ?? "";
  const isSunday =
    DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).weekday === 7;

  return isSunday ? value : weekStartOf(today);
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
    return { habit, days };
  });

  return rows.filter(({ habit, days }) => {
    if (days.length > 0) return true;

    return isCurrentWeek
      ? habit.active
      : weekAsked(habit, weekStart) !== undefined;
  });
};

/**
 * The week's seven days, each with its todos: those done on a day gone, today's
 * done then its open ones, and a day to come's as its own screen lists them.
 */
export const weekDays = (tasks: Task[], weekStart: string, today: string) => {
  return weekOf(weekStart).map((date) => {
    if (date > today) return { date, todos: todosAhead(tasks, date, today) };

    const done = doneOn(tasks, date, today);
    if (date < today) return { date, todos: done };

    const planned = todosAhead(tasks, date, today);
    const open = planned.filter((task) => task.done_date === null);

    return { date, todos: [...done, ...open] };
  });
};
