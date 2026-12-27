// Guards a notification's habits and default name: a wrong one shows no error.
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import { flippedHabitIds, nameForTime } from "./notifications";

const habit = (id: string, active: boolean) => ({ id, active }) as Habit;

describe("flippedHabitIds", () => {
  const habits = [
    habit("run", true),
    habit("walk", true),
    habit("read", false),
  ];

  it("adds one not held, and takes out one held", () => {
    expect(flippedHabitIds(["run"], habits, "walk")).toEqual(["run", "walk"]);
    expect(flippedHabitIds(["run", "walk"], habits, "run")).toEqual(["walk"]);
  });

  it("keeps a held habit that's stopped, and drops a deleted one", () => {
    expect(flippedHabitIds(["read", "gone"], habits, "run")).toEqual([
      "read",
      "run",
    ]);
  });

  it("neither adds nor takes out one stopped or deleted", () => {
    expect(flippedHabitIds(["read"], habits, "read")).toEqual(["read"]);
    expect(flippedHabitIds(["run"], habits, "read")).toEqual(["run"]);
    expect(flippedHabitIds(["run"], habits, "gone")).toEqual(["run"]);
  });
});

describe("nameForTime", () => {
  it("names one by the part of the day it rings", () => {
    const times = ["11:59", "12:00", "17:00", "18:30"];

    expect(times.map(nameForTime)).toEqual([
      "Morning",
      "Afternoon",
      "Evening",
      "Evening",
    ]);
  });
});
