import { DateTime } from "luxon";

import type { Task } from "./api";
import {
  formatDayOfMonth,
  formatHeaderDay,
  formatShortWeekday,
  formatTime,
} from "./dates";
import { CARRY_OVER_DAYS } from "./tasksForDay";
import { latestDay, newestFirst, oldestFirst, soonestDay } from "./todoGroups";

const DAYS_AHEAD = 7;
// Today shows this many, more when more are planned for it.
const ROOM = 5;

// The earliest planned day still carried over to `date`.
const carriedFrom = (date: string): string => {
  const day = DateTime.fromISO(date, { zone: "utc" });

  return day.minus({ days: CARRY_OVER_DAYS }).toISODate()!;
};

// A note with the todo's time: none once carried over to `date`.
const withTime = (
  note: string | undefined,
  task: Task,
  date: string,
): string | undefined => {
  const { timing, planned_date } = task;
  if (timing === null || planned_date === null || planned_date < date) {
    return note;
  }
  const time = formatTime(timing.time);

  return note === undefined ? time : `${note}, ${time}`;
};

const dayNote = (task: Task, date: string): string | undefined => {
  const planned = task.planned_date;
  if (planned === null || planned === date) return undefined;
  if (planned > date) return formatHeaderDay(planned, date);

  // A weekday names one day only within the carry-over week.
  return planned < carriedFrom(date)
    ? `from ${formatHeaderDay(planned, date)}`
    : `from ${formatShortWeekday(planned)}`;
};

/** What a row says about its planned day and time, seen from `date`. */
export const noteFor = (task: Task, date: string): string | undefined => {
  return withTime(dayNote(task, date), task, date);
};

/** The last of the seven days after `today`. */
const lastDayAhead = (today: string): string => {
  const day = DateTime.fromISO(today, { zone: "utc" });

  return day.plus({ days: DAYS_AHEAD }).toISODate()!;
};

/**
 * What a row of a list seen from `today` says about its planned day: "Tomorrow"
 * or "Sun 27" within the seven days ahead, else as `noteFor`.
 */
export const listNote = (task: Task, today: string): string | undefined => {
  const planned = task.planned_date;
  if (planned === null || planned <= today || planned > lastDayAhead(today)) {
    return noteFor(task, today);
  }

  const day = DateTime.fromISO(today, { zone: "utc" });
  const tomorrow = day.plus({ days: 1 }).toISODate();

  const note = planned === tomorrow ? "Tomorrow" : formatDayOfMonth(planned);

  return withTime(note, task, today);
};

/** What an add says of a todo its screen doesn't list. */
export const addedElsewhere = (task: Task, today: string): string => {
  return task.planned_date === null
    ? "Added with no date, in Lists"
    : `Added for ${formatHeaderDay(task.planned_date, today)}`;
};

// Today's own, then others while there's room. A done one holds its place.
const todayTodos = (
  tasks: Task[],
  today: string,
  kept: ReadonlySet<string>,
): Task[] => {
  const listed = tasks.filter(
    (t) => t.done_date === null || t.done_date === today,
  );
  const earliest = carriedFrom(today);
  const dated = listed.filter((t) => t.planned_date !== null);

  const own = dated.filter((t) => t.planned_date === today).sort(oldestFirst);
  const leftOver = dated
    .filter((t) => t.planned_date! >= earliest && t.planned_date! < today)
    .sort(latestDay);
  // A repeating one waits for its day, or a tick would pop the next one in.
  const comingUp = dated
    .filter((t) => t.planned_date! > today && t.repeat === null)
    .sort(soonestDay);
  const noDate = listed
    .filter((t) => t.planned_date === null)
    .sort(newestFirst);

  // Older than that: only the places nothing else takes.
  const older = dated.filter((t) => t.planned_date! < earliest).sort(latestDay);

  // One with a kept place takes its room first, and stays in the order.
  const candidates = [...leftOver, ...comingUp, ...noDate, ...older];
  const isKept = (t: Task) => kept.has(t.id);
  const keptCount = candidates.filter(isKept).length;
  const room = Math.max(0, ROOM - own.length - keptCount);
  const fill = new Set(candidates.filter((t) => !isKept(t)).slice(0, room));
  const others = candidates.filter((t) => isKept(t) || fill.has(t));
  const shown = [...own, ...others];

  // Done today with no room for it: still shown, last.
  const rest = listed
    .filter((t) => t.done_date !== null && !shown.includes(t))
    .sort(oldestFirst);

  return [...shown, ...rest];
};

// Planned for a day to come, and open or done today.
const aheadTodos = (tasks: Task[], date: string, today: string): Task[] => {
  const planned = tasks.filter(
    (t) =>
      t.planned_date === date &&
      (t.done_date === null || t.done_date === today),
  );

  return planned.sort(oldestFirst);
};

// Done on a day gone, or still open: planned for it, or kept.
const pastTodos = (
  tasks: Task[],
  date: string,
  kept: ReadonlySet<string>,
): Task[] => {
  const listed = tasks.filter(
    (t) =>
      t.done_date === date ||
      (t.done_date === null && (t.planned_date === date || kept.has(t.id))),
  );

  return listed.sort(oldestFirst);
};

/**
 * The todos the screen of `date` shows, in order. Those of `kept` stay listed:
 * on a past day its open ones, on today each has a place.
 */
export const dayTodos = (
  tasks: Task[],
  date: string,
  today: string,
  kept: ReadonlySet<string> = new Set(),
) => {
  let shown: Task[];
  if (date === today) shown = todayTodos(tasks, today, kept);
  else if (date > today) shown = aheadTodos(tasks, date, today);
  else shown = pastTodos(tasks, date, kept);

  // "Tomorrow" is only true seen from today.
  const note = date === today ? listNote : noteFor;

  return shown.map((task) => ({ task, note: note(task, date) }));
};

/** The todos done on `date`, as the screen of `date` orders them. */
export const doneOn = (tasks: Task[], date: string, today: string): Task[] => {
  const shown = dayTodos(tasks, date, today).map((row) => row.task);

  return shown.filter((task) => task.done_date === date);
};
