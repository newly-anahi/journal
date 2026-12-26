// Guards the phone's one copy of the list: a bad conversion loses reminders with
// no error, and an unreadable list is replaced by an empty one.
import { describe, expect, it } from "vitest";

import { ALL_DAYS, fromOldKeys, isStoredNotifications } from "./notifications";

const water = {
  id: 3,
  time: "07:05",
  text: "Water the plants",
  days: [1, 4],
  on: true,
};
const example = {
  id: 1,
  time: "23:00",
  text: "Time to journal",
  days: ALL_DAYS,
  on: false,
};
const morning = (time: string, on: boolean) => JSON.stringify({ time, on });

describe("fromOldKeys", () => {
  it("keeps reminders, and the morning list as one of todos", () => {
    const list = fromOldKeys(JSON.stringify([water]), morning("08:00", true));

    expect(list).toEqual([
      {
        id: 3,
        time: "07:05",
        days: [1, 4],
        on: true,
        words: "Water the plants",
        todos: false,
        habitIds: [],
      },
      {
        id: 4,
        time: "08:00",
        days: ALL_DAYS,
        on: true,
        words: "",
        todos: true,
        habitIds: [],
      },
    ]);
    expect(isStoredNotifications(JSON.stringify(list))).toBe(true);
  });

  it("keeps a morning list that is off but had its time changed", () => {
    expect(fromOldKeys(null, morning("06:30", false))).toMatchObject([
      { time: "06:30", on: false, todos: true },
    ]);
  });

  it("leaves out what the app wrote on its own", () => {
    const list = fromOldKeys(
      JSON.stringify([example]),
      morning("08:00", false),
    );

    expect(list).toEqual([]);
  });

  it("keeps the example once changed", () => {
    const stored = JSON.stringify([{ ...example, on: true }]);

    expect(fromOldKeys(stored, null)).toHaveLength(1);
  });

  it.each(["on", "{}", "null", JSON.stringify([{ ...water, days: [] }])])(
    "takes nothing from unreadable %s",
    (stored) => {
      expect(fromOldKeys(stored, stored)).toEqual([]);
    },
  );

  it("still converts one key when the other is unreadable", () => {
    expect(fromOldKeys("on", morning("08:00", true))).toHaveLength(1);
    expect(fromOldKeys(JSON.stringify([water]), "on")).toHaveLength(1);
  });
});
