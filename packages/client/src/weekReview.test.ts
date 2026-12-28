// Guards what a week claims happened: a wrong week, a habit listed as missed
// before it existed, or a task in the neighbouring week all read as fact.
import { describe, expect, it } from "vitest";
import type { Habit, Task } from "./api";
import { isWeekMet } from "./habitWeek";
import { weekFromQuery, shiftWeek, weekDays, weekHabits } from "./weekReview";

// A Thursday, in the week of Sunday 2026-12-20.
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
  repeat: null,
  timing: null,
  number: 1,
  created_at: "2026-12-24T10:00:00.000Z",
});

describe("weekFromQuery", () => {
  it("takes the URL's Sunday", () => {
    expect(weekFromQuery("2026-12-06", TODAY)).toBe("2026-12-06");
  });

  it("takes a week to come", () => {
    expect(weekFromQuery("2027-01-03", TODAY)).toBe("2027-01-03");
  });

  it.each([undefined, "junk", "2026-13-01", "2026-12-07", "2026-12-28"])(
    "falls back to this week for %s",
    (param) => {
      expect(weekFromQuery(param, TODAY)).toBe("2026-12-20");
    },
  );
});

describe("shiftWeek", () => {
  it("crosses a year", () => {
    expect(shiftWeek("2026-12-27", 1)).toBe("2027-01-03");
    expect(shiftWeek("2027-01-03", -1)).toBe("2026-12-27");
  });
});

describe("weekHabits", () => {
  const habits = [
    habit("twice", ["2026-12-21", "2026-12-23"]),
    habit("never", []),
  ];

  it("lists every habit in the current week", () => {
    const rows = weekHabits(habits, "2026-12-20", true);

    expect(rows.map((row) => [row.habit.id, row.days])).toEqual([
      ["twice", ["2026-12-21", "2026-12-23"]],
      ["never", []],
    ]);
  });

  it("lists only done habits in a week that asked for none", () => {
    const rows = weekHabits(habits, "2026-12-20", false);

    expect(rows.map((row) => row.habit.id)).toEqual(["twice"]);
  });

  it("lists those another week asked for", () => {
    const asked = {
      ...habit("asked", []),
      active: false,
      weeks: [{ start_date: "2026-12-13", times_per_week: 2 }],
    };

    const rows = weekHabits([asked, habit("new", [])], "2026-12-13", false);

    expect(rows.map((row) => row.habit.id)).toEqual(["asked"]);
  });

  it("drops a stopped habit from this week unless done in it", () => {
    const stopped = [
      { ...habit("done", ["2026-12-21"]), active: false },
      { ...habit("not", []), active: false },
    ];

    const rows = weekHabits(stopped, "2026-12-20", true);

    expect(rows.map((row) => row.habit.id)).toEqual(["done"]);
  });
});

describe("isWeekMet", () => {
  const met = (doneDates: string[], weeks: Habit["weeks"]) => {
    return isWeekMet({ ...habit("habit", doneDates), weeks }, "2026-12-13");
  };
  const asked = [{ start_date: "2026-12-13", times_per_week: 2 }];

  it("goes by the number a past week asked for", () => {
    expect(met(["2026-12-14", "2026-12-15"], asked)).toBe(true);
    expect(met(["2026-12-14"], asked)).toBe(false);
  });

  it("stays met with a day more than asked", () => {
    expect(met(["2026-12-14", "2026-12-15", "2026-12-16"], asked)).toBe(true);
  });

  it("is not met in a week with no number", () => {
    expect(met(["2026-12-14", "2026-12-15"], [])).toBe(false);
  });
});

describe("weekDays", () => {
  const planned = (id: string, date: string, done: string | null = null) => ({
    ...task(id, done),
    planned_date: date,
  });
  const listed = (tasks: ReturnType<typeof task>[], weekStart: string) => {
    const days = weekDays(tasks, weekStart, TODAY);

    return days.map((day) => day.todos.map((t) => t.id));
  };

  it("gives a day gone only what was done on it", () => {
    const tasks = [
      task("monday", "2026-12-21"),
      planned("left open", "2026-12-21"),
      task("before", "2026-12-19"),
      task("also monday", "2026-12-21"),
    ];

    expect(listed(tasks, "2026-12-20")[1]).toEqual(["also monday", "monday"]);
  });

  it("gives today those done and those planned, as Today orders them", () => {
    const tasks = [
      planned("open", TODAY),
      task("no day", null),
      planned("left over", "2026-12-23"),
      task("done", TODAY),
    ];

    expect(listed(tasks, "2026-12-20")[4]).toEqual(["open", "done"]);
  });

  it("gives a day to come its planned ones, those done today too", () => {
    const tasks = [
      planned("open", "2026-12-26"),
      planned("ticked", "2026-12-26", TODAY),
      planned("done before", "2026-12-26", "2026-12-23"),
    ];

    const days = listed(tasks, "2026-12-20");

    expect(days).toHaveLength(7);
    expect(days[6]).toEqual(["open", "ticked"]);
    expect(days[4]).toEqual(["ticked"]);
  });

  it("lists the planned ones of a week to come", () => {
    const tasks = [planned("monday", "2026-12-28")];

    expect(listed(tasks, "2026-12-27")[1]).toEqual(["monday"]);
  });
});
