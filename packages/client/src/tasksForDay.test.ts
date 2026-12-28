// Guards the edges of the carry-over week: a notification naming the wrong todos
// shows no error.
import { describe, expect, it } from "vitest";

import type { Task } from "./api";
import { tasksForDay } from "./tasksForDay";

const task = (
  id: string,
  plannedDate: string | null,
  doneDate: string | null = null,
): Task => {
  const created_at = "2026-12-24T10:00:00.000Z";
  return {
    id,
    text: id,
    done_date: doneDate,
    planned_date: plannedDate,
    description: null,
    location: null,
    checklist: [],
    repeat: null,
    timing: null,
    number: 1,
    created_at,
  };
};

const idsOn = (tasks: Task[], date: string) =>
  tasksForDay(tasks, date).map((t) => t.id);

describe("tasksForDay", () => {
  it("carries a task over for 6 days, not 7", () => {
    const tasks = [task("7 back", "2026-12-17"), task("6 back", "2026-12-18")];

    expect(idsOn(tasks, "2026-12-24")).toEqual(["6 back"]);
  });

  it("carries over across a month and a year boundary", () => {
    const tasks = [task("7 back", "2026-12-27"), task("6 back", "2026-12-28")];

    expect(idsOn(tasks, "2027-01-03")).toEqual(["6 back"]);
  });

  it("orders the shown day first, then the most recently carried over", () => {
    const tasks = [
      task("monday", "2026-12-21"),
      task("today", "2026-12-24"),
      task("wednesday", "2026-12-23"),
    ];

    expect(idsOn(tasks, "2026-12-24")).toEqual([
      "today",
      "wednesday",
      "monday",
    ]);
  });

  it("leaves out done, later and undated tasks", () => {
    const tasks = [
      task("done", "2026-12-24", "2026-12-24"),
      task("tomorrow", "2026-12-25"),
      task("no day", null),
    ];

    expect(idsOn(tasks, "2026-12-24")).toEqual([]);
  });
});
