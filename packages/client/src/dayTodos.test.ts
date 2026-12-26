// Guards what a day lists: a todo left off or listed twice shows no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Task } from "./api";
import { dayTodos } from "./dayTodos";
import { planListed } from "./notificationPlan";

const TODAY = "2026-12-24";

const task = (
  id: string,
  plannedDate: string | null,
  doneDate: string | null = null,
  created = "01",
): Task => {
  const created_at = `2026-12-${created}T10:00:00.000Z`;

  return {
    id,
    text: id,
    done_date: doneDate,
    planned_date: plannedDate,
    description: null,
    location: null,
    checklist: [],
    created_at,
  };
};

const ids = (tasks: Task[], date = TODAY) =>
  dayTodos(tasks, date, TODAY).map((row) => row.task.id);

describe("dayTodos", () => {
  it("fills what today's own leave of five, in order", () => {
    const tasks = [
      task("old no date", null, null, "01"),
      task("new no date", null, null, "02"),
      task("next week", "2026-12-30"),
      task("tomorrow", "2026-12-25"),
      task("monday", "2026-12-21"),
      task("yesterday", "2026-12-23"),
      task("stale", "2026-12-17"),
      task("own", TODAY),
    ];

    expect(ids(tasks)).toEqual([
      "own",
      "yesterday",
      "monday",
      "tomorrow",
      "next week",
    ]);
  });

  it("lists a todo over six days late here, never in a notification", () => {
    const tasks = [task("stale", "2026-12-17")];
    const morning = DateTime.fromISO(`${TODAY}T07:00`, { zone: "utc" });
    const list = [
      {
        id: 1,
        time: "08:00",
        days: [1, 2, 3, 4, 5, 6, 7],
        on: true,
        name: "Morning",
        minutes: null,
        todos: true,
        habitIds: [],
      },
    ];

    expect(ids(tasks)).toEqual(["stale"]);
    const bodies = planListed(list, tasks, [], morning).map((n) => n.body);

    expect(new Set(bodies)).toEqual(new Set([""]));
  });

  it("shows all of today's own past five, and no others", () => {
    const own = ["a", "b", "c", "d", "e", "f"].map((id) => task(id, TODAY));

    expect(ids([...own, task("other", null)])).toHaveLength(6);
  });

  it("keeps a ticked one in place, and last when there's no room", () => {
    const tasks = [
      task("ticked", "2026-12-23", TODAY),
      ...["a", "b", "c", "d"].map((id) => task(id, TODAY)),
      task("open", "2026-12-22"),
      task("ticked later", null, TODAY),
    ];

    expect(ids(tasks)).toEqual(["a", "b", "c", "d", "ticked", "ticked later"]);
  });

  it("shows on another day what was done then or is still open for it", () => {
    const tasks = [
      task("done then", null, "2026-12-20"),
      task("open for it", "2026-12-20"),
      task("done since", "2026-12-20", "2026-12-22"),
    ];

    expect(ids(tasks, "2026-12-20")).toEqual(["done then", "open for it"]);
  });

  it("notes where a todo comes from", () => {
    const tasks = [
      task("own", TODAY),
      task("monday", "2026-12-21"),
      task("saturday", "2026-12-26"),
    ];

    const notes = dayTodos(tasks, TODAY, TODAY).map((row) => row.note);

    expect(notes).toEqual([undefined, "from Mon", "Sat 26"]);
  });
});
