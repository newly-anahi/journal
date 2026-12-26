// Guards the week's edges: a Sunday counted into the week before, or one cut at
// New Year, would show a wrong count with no error.
import { describe, expect, it } from "vitest";

import { countDoneInWeek, habitWeeks, isWeekMet, weekOf } from "./habitWeek";

describe("weekOf", () => {
  it("starts on the day itself for a Sunday", () => {
    const week = weekOf("2026-12-20");

    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-12-20");
    expect(week[6]).toBe("2026-12-26");
  });

  it("puts a Saturday with the Sunday before", () => {
    const week = weekOf("2026-12-26");

    expect(week[0]).toBe("2026-12-20");
    expect(week[6]).toBe("2026-12-26");
  });

  it("spans a year boundary", () => {
    expect(weekOf("2027-01-01")).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
});

describe("countDoneInWeek", () => {
  it("counts only the days of that week", () => {
    const doneDates = ["2026-12-19", "2026-12-20", "2026-12-26", "2026-12-27"];

    expect(countDoneInWeek(doneDates, "2026-12-24")).toBe(2);
  });

  it("counts both sides of New Year in one week", () => {
    const doneDates = ["2026-12-31", "2027-01-01"];

    expect(countDoneInWeek(doneDates, "2026-12-28")).toBe(2);
  });
});

// A Thursday, its week Dec 20 to 26.
const TODAY = "2026-12-24";

const asked = (start_date: string, times_per_week: number) => ({
  start_date,
  times_per_week,
});

describe("isWeekMet", () => {
  const done_dates = ["2026-12-14", "2026-12-15", "2026-12-22"];

  it("holds each week to its own number", () => {
    const weeks = [asked("2026-12-13", 2), asked("2026-12-20", 3)];

    expect(isWeekMet({ done_dates, weeks }, "2026-12-18")).toBe(true);
    expect(isWeekMet({ done_dates, weeks }, TODAY)).toBe(false);
  });

  it("is false for a week that asked for none", () => {
    expect(isWeekMet({ done_dates, weeks: [] }, TODAY)).toBe(false);
  });
});

describe("habitWeeks", () => {
  const states = (habit: Parameters<typeof habitWeeks>[0]) =>
    habitWeeks(habit, TODAY).weeks.map((week) => week.state);

  it("gives twelve weeks, a changed number judged by each", () => {
    const habit = {
      done_dates: ["2026-12-07", "2026-12-14"],
      weeks: [asked("2026-12-06", 1), asked("2026-12-13", 2)],
    };

    expect(habitWeeks(habit, TODAY).weeks.at(0)?.start).toBe("2026-10-04");
    expect(states(habit)).toHaveLength(12);
    expect(states(habit).slice(9)).toEqual(["met", "partial", "none"]);
  });

  it("shows days done before weeks were kept, uncounted", () => {
    const habit = { done_dates: ["2026-12-08"], weeks: [] };

    expect(states(habit).slice(9)).toEqual(["partial", "none", "none"]);
    expect(habitWeeks(habit, TODAY)).toMatchObject({ met: 0, asked: 0 });
  });

  it("counts no week after a habit stopped", () => {
    const habit = { done_dates: [], weeks: [asked("2026-12-06", 3)] };

    expect(states(habit).slice(9)).toEqual(["empty", "none", "none"]);
    expect(habitWeeks(habit, TODAY)).toMatchObject({ met: 0, asked: 1 });
  });

  it("counts this week only once met", () => {
    const weeks = [asked("2026-12-13", 1), asked("2026-12-20", 2)];
    const unmet = { done_dates: ["2026-12-14", "2026-12-21"], weeks };
    const met = { done_dates: [...unmet.done_dates, TODAY], weeks };

    expect(habitWeeks(unmet, TODAY)).toMatchObject({ met: 1, asked: 1 });
    expect(habitWeeks(met, TODAY)).toMatchObject({ met: 2, asked: 2 });
  });
});
