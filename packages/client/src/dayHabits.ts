import type { Habit } from "./api";
import { formatShortWeekday } from "./dates";
import { weekAsked, weekOf } from "./habitWeek";

// What a habit still asks of the week, seen from today.
const weekNote = (habit: Habit, today: string): string | undefined => {
  const week = weekOf(today);
  const doneDays = week.filter((day) => habit.done_dates.includes(day));

  const missing = habit.times_per_week - doneDays.length;
  if (missing <= 0) return "done this week";

  const free = week.filter(
    (day) => day >= today && !habit.done_dates.includes(day),
  );
  if (free.length >= missing) return `${missing} more this week`;

  // Out of reach: the days it was done, never how short it fell.
  if (doneDays.length === 0) return undefined;
  return doneDays.map((day) => formatShortWeekday(day)).join(" ");
};

/** An active habit, or one ticked on `date`. */
export const isActiveOrDone = (habit: Habit, date: string): boolean => {
  return habit.active || habit.done_dates.includes(date);
};

/**
 * The habits the screen of `date` shows. Today: active or ticked ones still
 * asking or ticked. Another day: active, done that day or asked by its week.
 */
export const dayHabits = (habits: Habit[], date: string, today: string) => {
  const shown = habits.filter(
    (habit) =>
      isActiveOrDone(habit, date) ||
      (date !== today && weekAsked(habit, date) !== undefined),
  );

  const rows = shown.map((habit) => {
    const done = habit.done_dates.includes(date);
    const note = date === today ? weekNote(habit, today) : undefined;

    return { habit, done, note };
  });
  if (date !== today) return rows;

  // Target met and not ticked today: nothing left to show.
  return rows.filter((row) => row.done || row.note !== "done this week");
};
