// Guards the order of lists the server can't sort: a wrong one shows no error.
import { describe, expect, it } from "vitest";

import { sortBucketItems, sortByName, sortHabits } from "./sort";

describe("sortByName", () => {
  it("orders by name", () => {
    const sets = ["work", "Evening", "dreams"].map((name) => ({
      id: name,
      name,
    }));

    expect(sortByName(sets).map((set) => set.name)).toEqual([
      "dreams",
      "Evening",
      "work",
    ]);
  });
});

describe("sortHabits", () => {
  it("puts the most days a week first, then orders by name", () => {
    const habits = [
      { id: "1", text: "swim", times_per_week: 2 },
      { id: "2", text: "walk", times_per_week: 7 },
      { id: "3", text: "Read", times_per_week: 7 },
    ];

    expect(sortHabits(habits).map((habit) => habit.text)).toEqual([
      "Read",
      "walk",
      "swim",
    ]);
  });
});

describe("sortBucketItems", () => {
  const item = (text: string, ...dates: string[]) => ({
    id: text,
    text,
    completions: dates.map((done_date) => ({ done_date })),
  });

  it("puts never done first by name, then the latest done", () => {
    const items = [
      item("kayak", "2026-01-05"),
      item("sail"),
      item("hike", "2025-06-01", "2026-03-02"),
      item("Climb"),
    ];

    expect(sortBucketItems(items, "2026-12-24").map((i) => i.text)).toEqual([
      "Climb",
      "sail",
      "hike",
      "kayak",
    ]);
  });

  it("moves nothing for a tick on the shown day", () => {
    const items = [item("sail", "2026-12-24"), item("swim")];

    const sorted = sortBucketItems(items, "2026-12-24");

    expect(sorted.map((i) => i.text)).toEqual(["sail", "swim"]);
  });
});
