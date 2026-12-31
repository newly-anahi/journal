import type { DateTime } from "luxon";

import type { Habit, JournalEvent, Task } from "./api";
import { formatTime } from "./dates";
import { dayItems, isItemDone, itemTitle } from "./dayColumn";
import { dayHabits, habitCards, laterTimes } from "./dayHabits";
import { dayTodos } from "./dayTodos";
import type { JournalNotification } from "./notifications";
import { sortHabits } from "./sort";

// What the home screen widgets are given: names, times and days, never a
// description, a location, a note or one of the phone's events.

const DAYS_AHEAD = 14;

/** An open todo or habit of the day, its time as the screen words it. */
type WidgetRow = { name: string; time?: string; held: boolean };

/** One of the journal's own on a day: minutes on the clock, none for all day. */
type WidgetEvent = {
  name: string;
  start?: number;
  end?: number;
};

type WidgetDay = {
  day: string;
  todos: WidgetRow[];
  habits: WidgetRow[];
  events: WidgetEvent[];
};

type WidgetCopy = { days: WidgetDay[] };

export type WidgetLists = {
  tasks: Task[];
  habits: Habit[];
  events: JournalEvent[];
  notifications: JournalNotification[];
};

const todoRows = (
  tasks: Task[],
  day: string,
  held: ReadonlySet<string>,
): WidgetRow[] => {
  const rows = dayTodos(tasks, day, day, held);
  const open = rows.filter(({ task }) => task.done_date === null);

  return open.map(({ task }) => {
    // A time shows only on its own day.
    const { timing, planned_date } = task;
    const time =
      timing !== null && planned_date === day
        ? formatTime(timing.time)
        : undefined;

    return { name: task.text, time, held: held.has(task.id) };
  });
};

const habitRows = (
  lists: WidgetLists,
  now: DateTime,
  held: ReadonlySet<string>,
): WidgetRow[] => {
  const today = now.toISODate()!;
  const rows = dayHabits(sortHabits(lists.habits), today, today);
  const cards = habitCards(rows, laterTimes(lists.notifications, now));
  const open = cards.flatMap((card) => card.rows).filter((row) => !row.done);

  return open.map(({ habit, time }) => ({
    name: habit.text,
    time: time === undefined ? undefined : formatTime(time),
    held: held.has(habit.id),
  }));
};

const eventsOfDay = (
  lists: WidgetLists,
  day: string,
  today: string,
): WidgetEvent[] => {
  const { notifications, events, tasks } = lists;
  const journal = { events, tasks };
  const { allDay, timed } = dayItems(day, [], notifications, journal, today);
  const whole = allDay.map((item) => ({ name: itemTitle(item) }));
  const open = timed.filter((item) => !isItemDone(item));
  const parts = open.map((item) => {
    const { start, end } = item;

    return { name: itemTitle(item), start, end };
  });

  return [...whole, ...parts];
};

/**
 * The widgets' copy at `now`: each day's open todos and habits in Today's order,
 * and the journal's own events. `held` are today's ids.
 */
export const widgetCopy = (
  lists: WidgetLists,
  held: string[],
  now: DateTime,
): WidgetCopy => {
  const today = now.toISODate()!;
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => {
    // A day not begun is as it will be at its start.
    const at = i === 0 ? now : now.plus({ days: i }).startOf("day");
    const day = at.toISODate()!;
    const heldIds = new Set(i === 0 ? held : []);

    return {
      day,
      todos: todoRows(lists.tasks, day, heldIds),
      habits: habitRows(lists, at, heldIds),
      events: eventsOfDay(lists, day, today),
    };
  });

  return { days };
};
