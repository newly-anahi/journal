import { DateTime } from "luxon";

import type { Habit, Task } from "./api";
import { countDoneInWeek, weekOf } from "./habitWeek";

export type CalendarView = "calendar" | "list" | "week";

type QueryParam = string | null | Array<string | null> | undefined;

export type HabitRow = { habit: Habit; count: number; reached: boolean };

/** The `?view=` value, the month grid when missing or unknown. */
export const readViewParam = (param: QueryParam): CalendarView => {
  const value = [param].flat().at(0);
  return value === "list" || value === "week" ? value : "calendar";
};

/** The Monday of the week `date` falls in. */
export const weekStartOf = (date: string): string => {
  return weekOf(date)[0]!;
};

/**
 * The Monday of the week to review: the `?week=` value when it is a Monday not
 * after this week, otherwise the week of `shownDate`, this week at the latest.
 */
export const reviewedWeek = (
  param: QueryParam,
  shownDate: string,
  today: string,
): string => {
  const thisWeek = weekStartOf(today);

  // `YYYY-MM-DD` strings sort like the days they name.
  const value = [param].flat().at(0) ?? "";
  const isMonday =
    DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).weekday === 1;
  if (isMonday && value <= thisWeek) return value;

  const shownWeek = weekStartOf(shownDate);
  return shownWeek < thisWeek ? shownWeek : thisWeek;
};

/** A week's Monday moved by whole weeks. */
export const shiftWeek = (weekStart: string, weeks: number): string => {
  const monday = DateTime.fromISO(weekStart, { zone: "utc" });
  return monday.plus({ weeks }).toISODate()!;
};

/** How many days of the week are in `entryDates`. */
export const countWrittenDays = (
  entryDates: Set<string>,
  weekStart: string,
): number => {
  return weekOf(weekStart).filter((day) => entryDates.has(day)).length;
};

/**
 * The habits of one week with their counts. The current week lists every habit,
 * another week only those ticked in it: a new habit didn't fail in old weeks.
 */
export const weekHabits = (
  habits: Habit[],
  weekStart: string,
  isCurrentWeek: boolean,
): HabitRow[] => {
  const rows = habits.map((habit) => {
    const count = countDoneInWeek(habit.done_dates, weekStart);
    return { habit, count, reached: count >= habit.times_per_week };
  });

  return rows.filter((row) => isCurrentWeek || row.count > 0);
};

/** The tasks done in the week, in the order they were done. */
export const weekDoneTasks = (tasks: Task[], weekStart: string): Task[] => {
  const week = weekOf(weekStart);
  const done = tasks.filter(
    (task) => task.done_date !== null && week.includes(task.done_date),
  );

  return done.sort((a, b) => a.done_date!.localeCompare(b.done_date!));
};
