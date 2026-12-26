import { DateTime } from "luxon";

import type { Task } from "./api";
import { formatShortDay, formatShortWeekday } from "./dates";
import { CARRY_OVER_DAYS } from "./taskSections";
import { latestDay, newestFirst, oldestFirst, soonestDay } from "./todoGroups";

// Today shows this many, more when more are planned for it.
const ROOM = 5;

// The earliest planned day still carried over to `date`.
const carriedFrom = (date: string): string => {
  const day = DateTime.fromISO(date, { zone: "utc" });

  return day.minus({ days: CARRY_OVER_DAYS }).toISODate()!;
};

/** What a row says about its planned day, seen from `date`. */
export const noteFor = (task: Task, date: string): string | undefined => {
  const planned = task.planned_date;
  if (planned === null || planned === date) return undefined;
  if (planned > date) return formatShortDay(planned);

  // A weekday names one day only within the carry-over week.
  return planned < carriedFrom(date)
    ? `from ${formatShortDay(planned)}`
    : `from ${formatShortWeekday(planned)}`;
};

// Today's own, then others while there's room. A done one holds its place.
const todayTodos = (tasks: Task[], today: string): Task[] => {
  const listed = tasks.filter(
    (t) => t.done_date === null || t.done_date === today,
  );
  const earliest = carriedFrom(today);
  const dated = listed.filter((t) => t.planned_date !== null);

  const own = dated.filter((t) => t.planned_date === today).sort(oldestFirst);
  const leftOver = dated
    .filter((t) => t.planned_date! >= earliest && t.planned_date! < today)
    .sort(latestDay);
  const comingUp = dated
    .filter((t) => t.planned_date! > today)
    .sort(soonestDay);
  const noDate = listed
    .filter((t) => t.planned_date === null)
    .sort(newestFirst);

  // Older than that: only the places nothing else takes.
  const older = dated.filter((t) => t.planned_date! < earliest).sort(latestDay);

  const room = Math.max(0, ROOM - own.length);
  const others = [...leftOver, ...comingUp, ...noDate, ...older].slice(0, room);
  const shown = [...own, ...others];

  // Done today with no room for it: still shown, last.
  const rest = listed
    .filter((t) => t.done_date !== null && !shown.includes(t))
    .sort(oldestFirst);

  return [...shown, ...rest];
};

/** The todos the screen of `date` shows, in order. */
export const dayTodos = (tasks: Task[], date: string, today: string) => {
  const shown =
    date === today
      ? todayTodos(tasks, today)
      : tasks
          .filter(
            (t) =>
              t.done_date === date ||
              (t.done_date === null && t.planned_date === date),
          )
          .sort(oldestFirst);

  return shown.map((task) => ({ task, note: noteFor(task, date) }));
};

/** The todos done on `date`, as the screen of `date` orders them. */
export const doneOn = (tasks: Task[], date: string, today: string): Task[] => {
  const shown = dayTodos(tasks, date, today).map((row) => row.task);

  return shown.filter((task) => task.done_date === date);
};
