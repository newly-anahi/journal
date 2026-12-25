// Guards what a week claims happened: a wrong week, a habit listed as missed
// before it existed, or a task in the neighbouring week all read as fact.
import { describe, expect, it } from "vitest";
import type { Habit, Task } from "./api";
import {
  countWrittenDays,
  readViewParam,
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
  done_dates: doneDates,
});

const task = (id: string, doneDate: string | null): Task => ({
  id,
  text: id,
  done_date: doneDate,
  planned_date: null,
  created_at: "2026-12-24T10:00:00.000Z",
});

describe("readViewParam", () => {
  it("reads a known view, else the calendar", () => {
    expect(readViewParam("week")).toBe("week");
    expect(readViewParam("list")).toBe("list");
    expect(readViewParam(undefined)).toBe("calendar");
    expect(readViewParam("year")).toBe("calendar");
  });
});

describe("reviewedWeek", () => {
  it("takes the URL's Monday", () => {
    expect(reviewedWeek("2026-12-07", TODAY, TODAY)).toBe("2026-12-07");
  });

  it.each([undefined, "junk", "2026-13-01", "2026-12-08", "2026-12-28"])(
    "falls back to the shown day's week for %s",
    (param) => {
      expect(reviewedWeek(param, "2026-12-16", TODAY)).toBe("2026-12-14");
    },
  );

  it("never falls back past this week", () => {
    expect(reviewedWeek(undefined, "2027-02-01", TODAY)).toBe("2026-12-21");
  });
});

describe("shiftWeek", () => {
  it("crosses a year", () => {
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftWeek("2027-01-04", -1)).toBe("2026-12-28");
  });
});

describe("countWrittenDays", () => {
  it("counts Monday to Sunday only", () => {
    const dates = new Set([
      "2026-12-20",
      "2026-12-21",
      "2026-12-27",
      "2026-12-28",
    ]);

    expect(countWrittenDays(dates, "2026-12-21")).toBe(2);
  });
});

describe("weekHabits", () => {
  const habits = [
    habit("twice", ["2026-12-21", "2026-12-23"]),
    habit("never", []),
  ];

  it("lists every habit in the current week", () => {
    const rows = weekHabits(habits, "2026-12-21", true);

    expect(rows.map((row) => [row.habit.id, row.count, row.reached])).toEqual([
      ["twice", 2, true],
      ["never", 0, false],
    ]);
  });

  it("lists only ticked habits in another week", () => {
    const rows = weekHabits(habits, "2026-12-21", false);

    expect(rows.map((row) => row.habit.id)).toEqual(["twice"]);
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
