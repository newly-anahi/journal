// Guards the phone's one copy of the list: a bad conversion loses reminders with
// no error, and an unreadable list is replaced by an empty one.
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import {
  ALL_DAYS,
  flippedHabitIds,
  isStoredNotifications,
  readNotifications,
} from "./notifications";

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

describe("readNotifications", () => {
  // As the phone stored them before a name and minutes.
  const worded =
    '[{"id":1,"time":"23:00","days":[1,2,3,4,5,6,7],"on":true,"words":"Time to journal","todos":false,"habitIds":[]}]';
  const wordless =
    '[{"id":2,"time":"11:59","days":[1],"on":true,"words":"","todos":true,"habitIds":[]},' +
    '{"id":3,"time":"12:00","days":[2],"on":false,"words":"","todos":true,"habitIds":[]},' +
    '{"id":4,"time":"17:00","days":[3],"on":true,"words":"","todos":true,"habitIds":[]},' +
    '{"id":5,"time":"18:30","days":[3],"on":true,"words":"  ","todos":true,"habitIds":[]}]';
  // A stopped habit's id stays in its notification.
  const stopped =
    '[{"id":6,"time":"07:00","days":[6,7],"on":true,"words":"","todos":false,"habitIds":["0b6f6c1e-3f0a-4f57-9d55-8f1f0c2a9b11"]}]';
  const mixed =
    '[{"id":7,"time":"08:00","days":[1],"on":true,"words":"Pills","todos":false,"habitIds":[]},' +
    '{"id":8,"time":"21:00","days":[5],"on":true,"name":"Wind down","minutes":30,"todos":false,"habitIds":[]},' +
    '{"id":9,"time":"13:00","days":[5],"on":true,"name":"Lunch","minutes":null,"todos":true,"habitIds":[]}]';

  const read = (stored: string) => {
    expect(isStoredNotifications(stored)).toBe(true);

    return readNotifications(stored);
  };

  it("takes an older one's `words` as its name", () => {
    expect(read(worded)).toEqual([
      {
        id: 1,
        time: "23:00",
        days: ALL_DAYS,
        on: true,
        name: "Time to journal",
        minutes: null,
        todos: false,
        habitIds: [],
      },
    ]);
  });

  it("names a blank one by its time", () => {
    expect(read(wordless).map((n) => n.name)).toEqual([
      "Morning",
      "Afternoon",
      "Evening",
      "Evening",
    ]);
  });

  it("keeps one holding only a stopped habit", () => {
    expect(read(stopped)).toMatchObject([
      { name: "Morning", habitIds: ["0b6f6c1e-3f0a-4f57-9d55-8f1f0c2a9b11"] },
    ]);
  });

  it("reads an empty list", () => {
    expect(read("[]")).toEqual([]);
  });

  it("reads both shapes in one list", () => {
    expect(read(mixed).map((n) => [n.name, n.minutes])).toEqual([
      ["Pills", null],
      ["Wind down", 30],
      ["Lunch", null],
    ]);
  });
});
