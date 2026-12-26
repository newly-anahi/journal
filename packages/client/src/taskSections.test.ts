// Guards the edges of the carry-over week and that no open task is lost or shown
// twice: either would hide or duplicate a task with no error.
import { describe, expect, it } from "vitest";

import type { Task } from "./api";
import { taskSections } from "./taskSections";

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
    created_at,
  };
};

const ids = (tasks: Task[]) => tasks.map((t) => t.id);

describe("taskSections", () => {
  it("carries a task over for 6 days, not 7", () => {
    const tasks = [task("7 back", "2026-12-17"), task("6 back", "2026-12-18")];

    const sections = taskSections(tasks, "2026-12-24");

    expect(ids(sections.forThisDay)).toEqual(["6 back"]);
    expect(ids(sections.anytime)).toEqual(["7 back"]);
  });

  it("carries over across a month and a year boundary", () => {
    const tasks = [task("7 back", "2026-12-27"), task("6 back", "2026-12-28")];

    const sections = taskSections(tasks, "2027-01-03");

    expect(ids(sections.forThisDay)).toEqual(["6 back"]);
    expect(ids(sections.anytime)).toEqual(["7 back"]);
  });

  it("orders the shown day first, then the most recently carried over", () => {
    const tasks = [
      task("monday", "2026-12-21"),
      task("today", "2026-12-24"),
      task("wednesday", "2026-12-23"),
    ];

    const sections = taskSections(tasks, "2026-12-24");

    expect(ids(sections.forThisDay)).toEqual(["today", "wednesday", "monday"]);
  });

  it("orders later soonest first and keeps the list's order for anytime", () => {
    const tasks = [
      task("january", "2027-01-02"),
      task("old", "2026-11-01"),
      task("tomorrow", "2026-12-25"),
      task("no day", null),
    ];

    const sections = taskSections(tasks, "2026-12-24");

    expect(ids(sections.later)).toEqual(["tomorrow", "january"]);
    expect(ids(sections.anytime)).toEqual(["old", "no day"]);
  });

  it("puts every open task in exactly one section", () => {
    const planned = [null, "2026-11-01"];
    for (let day = 10; day <= 31; day++) planned.push(`2026-12-${day}`);
    const tasks = planned.map((date) => task(String(date), date));

    const { forThisDay, anytime, later } = taskSections(tasks, "2026-12-24");

    const placed = ids([...forThisDay, ...anytime, ...later]);
    expect(placed.sort()).toEqual(ids(tasks).sort());
  });

  it("shows a done task only on the day it was done, whatever was planned", () => {
    const tasks = [
      task("done today", "2026-12-30", "2026-12-24"),
      task("done before", "2026-12-24", "2026-12-23"),
    ];

    const { forThisDay, anytime, later, doneThisDay } = taskSections(
      tasks,
      "2026-12-24",
    );

    expect(ids(doneThisDay)).toEqual(["done today"]);
    expect([...forThisDay, ...anytime, ...later]).toEqual([]);
  });
});
