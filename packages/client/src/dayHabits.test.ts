// Guards the week's count: a habit hidden or misreported shows no error.
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import { dayHabits } from "./dayHabits";

// A Thursday, its week Dec 21 to 27.
const TODAY = "2026-12-24";

const habit = (timesPerWeek: number, doneDates: string[]): Habit => ({
  id: "habit",
  text: "Read",
  minimum: null,
  times_per_week: timesPerWeek,
  done_dates: doneDates,
});

const rows = (h: Habit, date = TODAY) => dayHabits([h], date, TODAY);

describe("dayHabits", () => {
  it("says how many more while enough days are left", () => {
    expect(rows(habit(4, [])).at(0)?.note).toBe("4 more this week");
    expect(rows(habit(4, [TODAY])).at(0)?.note).toBe("3 more this week");
  });

  it("lists the days done once the target is out of reach", () => {
    const short = habit(7, ["2026-12-22", "2026-12-23"]);

    expect(rows(short).at(0)?.note).toBe("Tue Wed");
  });

  it("drops a met habit, unless ticked today", () => {
    expect(rows(habit(1, ["2026-12-22"]))).toEqual([]);
    expect(rows(habit(1, [TODAY])).at(0)?.note).toBe("done this week");
  });

  it("shows every habit on another day, with no note", () => {
    const met = habit(1, ["2026-12-22"]);

    expect(rows(met, "2026-12-22")).toEqual([
      { habit: met, done: true, note: undefined },
    ]);
  });
});
