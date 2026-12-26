import type { Habit } from "./api";
import { countDoneInWeek, weekAsked, weekOf } from "./habitWeek";

/** An active habit, or one ticked on `date`. */
export const isActiveOrDone = (habit: Habit, date: string): boolean => {
  return habit.active || habit.done_dates.includes(date);
};

/**
 * The habits the screen of `date` shows. Today: active or ticked ones still
 * asking or ticked. Another day of this week: active, done that day or asked by
 * its week. A day of an older week: done that day or asked by its week.
 */
export const dayHabits = (habits: Habit[], date: string, today: string) => {
  const isThisWeek = weekOf(date)[0] === weekOf(today)[0];
  const shown = habits.filter((habit) =>
    isThisWeek
      ? isActiveOrDone(habit, date) ||
        (date !== today && weekAsked(habit, date) !== undefined)
      : habit.done_dates.includes(date) || weekAsked(habit, date) !== undefined,
  );

  const rows = shown.map((habit) => {
    const done = habit.done_dates.includes(date);

    return { habit, done };
  });
  if (date !== today) return rows;

  // Target met and not ticked today: nothing left to show.
  return rows.filter(
    ({ habit, done }) =>
      done || countDoneInWeek(habit.done_dates, today) < habit.times_per_week,
  );
};
