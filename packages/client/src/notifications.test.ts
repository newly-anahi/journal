// Guards the phone's one copy of the list: a bad conversion loses reminders with
// no error, and an unreadable list is replaced by an empty one.
import { describe, expect, it } from "vitest";

import {
  ALL_DAYS,
  fromOldKeys,
  isStoredNotifications,
  readNotifications,
} from "./notifications";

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
        name: "Water the plants",
        minutes: null,
        todos: false,
        habitIds: [],
      },
      {
        id: 4,
        time: "08:00",
        days: ALL_DAYS,
        on: true,
        name: "Morning",
        minutes: null,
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
