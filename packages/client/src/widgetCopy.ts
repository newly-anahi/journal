import type { DateTime } from "luxon";

import type { Habit, JournalEvent, Task } from "./api";
import { formatTime } from "./dates";
import { dayItems, isItemDone, itemTitle } from "./dayColumn";
import { dayHabits, habitCards, laterTimes } from "./dayHabits";
import { dayTodos } from "./dayTodos";
import { shiftDay } from "./journalEvents";
import type { JournalNotification } from "./notifications";
import { sortHabits } from "./sort";

// What the home screen widgets are given: names, times and days, never a
// description, a location, a note or one of the phone's events.

// Also in the app's `Copy.DAYS_AHEAD`.
const DAYS_AHEAD = 14;

/** An open todo or habit of the day, its time as the screen words it. */
type WidgetRow = { name: string; time?: string; held: boolean };

/** One of the journal's own on a day: minutes on the clock, none for all day. */
type WidgetEvent = {
  day: string;
  name: string;
  start?: number;
  end?: number;
};

type WidgetCopy = {
  day: string;
  todos: WidgetRow[];
  habits: WidgetRow[];
  events: WidgetEvent[];
};

export type WidgetLists = {
  tasks: Task[];
  habits: Habit[];
  events: JournalEvent[];
  notifications: JournalNotification[];
};

const todoRows = (
  tasks: Task[],
  today: string,
  held: ReadonlySet<string>,
): WidgetRow[] => {
  const rows = dayTodos(tasks, today, today, held);
  const open = rows.filter(({ task }) => task.done_date === null);

  return open.map(({ task }) => {
    // A time is only today's on the day itself.
    const { timing, planned_date } = task;
    const time =
      timing !== null && planned_date === today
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
  const whole = allDay.map((item) => ({ day, name: itemTitle(item) }));
  const open = timed.filter((item) => !isItemDone(item));
  const parts = open.map((item) => {
    const { start, end } = item;

    return { day, name: itemTitle(item), start, end };
  });

  return [...whole, ...parts];
};

/**
 * The widgets' copy at `now`: today's open todos and habits in Today's order,
 * and the journal's own events for the days ahead. `held` are today's ids.
 */
export const widgetCopy = (
  lists: WidgetLists,
  held: string[],
  now: DateTime,
): WidgetCopy => {
  const day = now.toISODate()!;
  const heldIds = new Set(held);
  const events = Array.from({ length: DAYS_AHEAD }, (_, i) =>
    eventsOfDay(lists, shiftDay(day, i), day),
  );

  return {
    day,
    todos: todoRows(lists.tasks, day, heldIds),
    habits: habitRows(lists, now, heldIds),
    events: events.flat(),
  };
};
