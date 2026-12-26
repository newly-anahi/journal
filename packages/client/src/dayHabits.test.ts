// Guards the week's count: a habit hidden or misreported shows no error.
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import { dayHabits, isActiveOrDone } from "./dayHabits";

// A Thursday, its week Dec 20 to 26.
const TODAY = "2026-12-24";

const habit = (timesPerWeek: number, doneDates: string[]): Habit => ({
  id: "habit",
  text: "Read",
  minimum: null,
  times_per_week: timesPerWeek,
  active: true,
  done_dates: doneDates,
  weeks: [],
});

const rows = (h: Habit, date = TODAY) => dayHabits([h], date, TODAY);

describe("dayHabits", () => {
  it("keeps a habit while its week asks more, in reach or not", () => {
    expect(rows(habit(3, [TODAY]))).toHaveLength(1);
    expect(rows(habit(7, ["2026-12-22", "2026-12-23"]))).toHaveLength(1);
  });

  it("drops a met habit, unless ticked today", () => {
    expect(rows(habit(1, ["2026-12-22"]))).toEqual([]);
    expect(rows(habit(1, [TODAY]))).toHaveLength(1);
  });

  it("leaves an older week's day to what it asked or saw done", () => {
    expect(rows(habit(7, []), "2026-12-10")).toEqual([]);
  });

  it("shows every active habit on another day of this week", () => {
    const met = habit(1, ["2026-12-22"]);

    expect(rows(met, "2026-12-22")).toEqual([{ habit: met, done: true }]);
  });
});

describe("a stopped habit", () => {
  const stopped = (doneDates: string[], weeks: Habit["weeks"] = []): Habit => ({
    ...habit(7, doneDates),
    active: false,
    weeks,
  });

  it("shows today only when ticked today", () => {
    const asked = [{ start_date: "2026-12-20", times_per_week: 7 }];

    expect(rows(stopped([], asked))).toEqual([]);
    expect(rows(stopped([TODAY]))).toHaveLength(1);
  });

  it("shows another day when done on it or asked by its week", () => {
    const asked = [{ start_date: "2026-12-13", times_per_week: 7 }];

    expect(rows(stopped([], asked), "2026-12-18")).toHaveLength(1);
    expect(rows(stopped(["2026-12-10"]), "2026-12-10")).toHaveLength(1);
    expect(rows(stopped([], asked), "2026-12-10")).toEqual([]);
  });

  it("stays tickable only on a day it was ticked", () => {
    const done = stopped([TODAY]);

    expect(isActiveOrDone(done, TODAY)).toBe(true);
    expect(isActiveOrDone(done, "2026-12-23")).toBe(false);
  });
});
