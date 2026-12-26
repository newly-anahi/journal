import type { Task } from "./api";

// `created_at` strings, all ISO in one zone, sort like the instants they name.
export const oldestFirst = (a: Task, b: Task): number => {
  return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
};

export const newestFirst = (a: Task, b: Task): number => {
  return oldestFirst(b, a);
};

/** Soonest planned day first, within a day the oldest first. Both need a day. */
export const soonestDay = (a: Task, b: Task): number => {
  return a.planned_date!.localeCompare(b.planned_date!) || oldestFirst(a, b);
};

/** Latest planned day first, within a day the oldest first. Both need a day. */
export const latestDay = (a: Task, b: Task): number => {
  return b.planned_date!.localeCompare(a.planned_date!) || oldestFirst(a, b);
};

/** Every open task and those done `today`, each under its own planned day. */
export const todoGroups = (tasks: Task[], today: string) => {
  const earlier: Task[] = [];
  const todays: Task[] = [];
  const comingUp: Task[] = [];
  const noDate: Task[] = [];

  for (const task of tasks) {
    if (task.done_date !== null && task.done_date !== today) continue;

    const planned = task.planned_date;
    if (planned === null) noDate.push(task);
    else if (planned < today) earlier.push(task);
    else if (planned === today) todays.push(task);
    else comingUp.push(task);
  }

  earlier.sort(latestDay);
  todays.sort(oldestFirst);
  comingUp.sort(soonestDay);
  noDate.sort(newestFirst);

  return { earlier, today: todays, comingUp, noDate };
};
