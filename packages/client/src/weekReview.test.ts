// Guards what a week claims happened: a wrong week, a habit listed as missed
// before it existed, or a task in the neighbouring week all read as fact.
import { describe, expect, it } from "vitest";
import type { Habit, Task } from "./api";
import {
  daysAhead,
  reviewedWeek,
  shiftWeek,
  weekDoneTasks,
  weekHabits,
} from "./weekReview";

// A Thursday, in the week of Monday 2026-12-21.
const TODAY = "2026-12-24";

const habit = (id: string, doneDates: string[]): Habit => ({
  id,
  text: id,
  minimum: null,
  times_per_week: 2,
  active: true,
  done_dates: doneDates,
  weeks: [],
});

const task = (id: string, doneDate: string | null): Task => ({
  id,
  text: id,
  done_date: doneDate,
  planned_date: null,
  description: null,
  location: null,
  checklist: [],
  created_at: "2026-12-24T10:00:00.000Z",
});

describe("reviewedWeek", () => {
  it("takes the URL's Monday", () => {
    expect(reviewedWeek("2026-12-07", TODAY)).toBe("2026-12-07");
  });

  it.each([undefined, "junk", "2026-13-01", "2026-12-08", "2026-12-28"])(
    "falls back to this week for %s",
    (param) => {
      expect(reviewedWeek(param, TODAY)).toBe("2026-12-21");
    },
  );
});

describe("shiftWeek", () => {
  it("crosses a year", () => {
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftWeek("2027-01-04", -1)).toBe("2026-12-28");
  });
});

describe("weekHabits", () => {
  const habits = [
    habit("twice", ["2026-12-21", "2026-12-23"]),
    habit("never", []),
  ];

  it("lists every habit in the current week", () => {
    const rows = weekHabits(habits, "2026-12-21", true);

    expect(rows.map((row) => [row.habit.id, row.days])).toEqual([
      ["twice", ["2026-12-21", "2026-12-23"]],
      ["never", []],
    ]);
  });

  it("lists only done habits in a week that asked for none", () => {
    const rows = weekHabits(habits, "2026-12-21", false);

    expect(rows.map((row) => row.habit.id)).toEqual(["twice"]);
  });

  it("lists those another week asked for", () => {
    const asked = {
      ...habit("asked", []),
      active: false,
      weeks: [{ start_date: "2026-12-14", times_per_week: 2 }],
    };

    const rows = weekHabits([asked, habit("new", [])], "2026-12-14", false);

    expect(rows.map((row) => row.habit.id)).toEqual(["asked"]);
  });

  it("drops a stopped habit from this week unless done in it", () => {
    const stopped = [
      { ...habit("done", ["2026-12-21"]), active: false },
      { ...habit("not", []), active: false },
    ];

    const rows = weekHabits(stopped, "2026-12-21", true);

    expect(rows.map((row) => row.habit.id)).toEqual(["done"]);
  });
});

describe("weekDoneTasks", () => {
  it("takes the tasks done in the week, in date order", () => {
    const tasks = [
      task("sunday", "2026-12-27"),
      task("open", null),
      task("before", "2026-12-20"),
      task("monday", "2026-12-21"),
      task("after", "2026-12-28"),
    ];

    const done = weekDoneTasks(tasks, "2026-12-21");

    expect(done.map((t) => t.id)).toEqual(["monday", "sunday"]);
  });
});

describe("daysAhead", () => {
  it("lists open tasks on the seven days from tomorrow", () => {
    const planned = (id: string, date: string, done: string | null = null) => ({
      ...task(id, done),
      planned_date: date,
    });
    const tasks = [
      planned("today", TODAY),
      planned("tomorrow", "2026-12-25"),
      planned("done", "2026-12-25", TODAY),
      planned("seventh", "2026-12-31"),
      planned("eighth", "2027-01-01"),
    ];

    const days = daysAhead(tasks, TODAY);

    expect(days.map((day) => day.date).at(0)).toBe("2026-12-25");
    expect(days).toHaveLength(7);
    const listed = days.flatMap((day) => day.tasks.map((t) => t.id));
    expect(listed).toEqual(["tomorrow", "seventh"]);
  });
});
