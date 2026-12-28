// Guards a notification's habits and default name: a wrong one shows no error.
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import {
  nameForTime,
  switchedHabitIds,
  notificationChanges,
} from "./notifications";

const habit = (id: string, active: boolean) => ({ id, active }) as Habit;

describe("switchedHabitIds", () => {
  const habits = [
    habit("run", true),
    habit("walk", true),
    habit("read", false),
  ];
  const on = (held: string[], id: string) =>
    switchedHabitIds(held, habits, id, true);
  const off = (held: string[], id: string) =>
    switchedHabitIds(held, habits, id, false);

  it("adds one switched on, and takes out one switched off", () => {
    expect(on(["run"], "walk")).toEqual(["run", "walk"]);
    expect(off(["run", "walk"], "run")).toEqual(["walk"]);
  });

  it("keeps one as first tapped through a second tap", () => {
    expect(on(on([], "walk"), "walk")).toEqual(["walk"]);
    expect(off(off(["walk"], "walk"), "walk")).toEqual([]);
  });

  it("keeps a held habit that's stopped, and drops a deleted one", () => {
    expect(on(["read", "gone"], "run")).toEqual(["read", "run"]);
  });

  it("neither adds nor takes out one stopped or deleted", () => {
    expect(off(["read"], "read")).toEqual(["read"]);
    expect(on(["run"], "read")).toEqual(["run"]);
    expect(on(["run"], "gone")).toEqual(["run"]);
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

describe("notificationChanges", () => {
  const before = {
    name: "Morning",
    time: "08:00",
    days: [1, 2],
    minutes: null,
    notifies: true,
    todos: false,
    habitIds: ["a"],
  };

  it("sends nothing for an untouched one", () => {
    expect(notificationChanges(before, { ...before, days: [1, 2] })).toEqual(
      {},
    );
  });

  it("sends only what differs, a cleared length too", () => {
    const now = { ...before, habitIds: [], todos: true };
    expect(notificationChanges(before, now)).toEqual({
      habitIds: [],
      todos: true,
    });
    expect(notificationChanges({ ...before, minutes: 30 }, before)).toEqual({
      minutes: null,
    });
  });
});
