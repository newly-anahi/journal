// Guards where a swipe lands: a wrong screen, or one gone to unasked.
import { describe, expect, it } from "vitest";

import {
  pageKeyOf,
  shownOffset,
  type Sides,
  sidesOf,
  swipeStep,
} from "./screenSwipe";

// A Thursday.
const TODAY = "2026-12-24";

const sides = (name: string, query = {}, date = "") =>
  sidesOf({ name, date, query }, TODAY);
const addresses = (found: Sides | null) => [
  found?.previous?.to,
  found?.next?.to,
];

describe("sidesOf", () => {
  it("has the days on each side of a day, keeping what opened it", () => {
    const found = sides("phone-day", { from: "week" }, "2026-12-31");

    const day = (date: string) => ({
      name: "phone-day",
      params: { date },
      query: { from: "week" },
    });
    expect(addresses(found)).toEqual([day("2026-12-30"), day("2027-01-01")]);
    expect(found?.next?.label).toBe("Fri 1 Jan 2027");
  });

  it("has the weeks on each side of the one shown", () => {
    const found = sides("phone-week", { week: "2026-12-27" });

    expect([found?.previous, found?.next]).toEqual([
      {
        label: "Week of 20 Dec",
        to: { name: "phone-week", query: { week: "2026-12-20" } },
      },
      {
        label: "Week of 3 Jan 2027",
        to: { name: "phone-week", query: { week: "2027-01-03" } },
      },
    ]);
  });

  const labels = (list?: string) => {
    const found = sides("phone-lists", { list });
    return [found?.previous?.label, found?.next?.label];
  };

  it.each([
    [undefined, undefined, "Habits"],
    ["todos", undefined, "Habits"],
    ["habits", "Todos", "Bucket"],
    ["questions", "Bucket", "Notes"],
    ["notes", "Questions", undefined],
    ["lessons", "Questions", undefined],
  ])("has the lists beside %s, with no wrap", (list, previous, next) => {
    expect(labels(list)).toEqual([previous, next]);
  });

  it("keeps a list's way back", () => {
    const found = sides("phone-lists", { from: "day" });

    expect(found?.next?.to.query).toEqual({ list: "habits", from: "day" });
  });

  it("has nothing beside another screen", () => {
    expect([sides("phone-question"), sides("phone-calendar")]).toEqual([
      null,
      null,
    ]);
  });
});

describe("pageKeyOf", () => {
  it.each<[string, string, Record<string, string>, string]>([
    ["phone-day", "2026-12-31", {}, "2026-12-31"],
    ["phone-question", "2026-12-31", {}, "2026-12-31"],
    ["phone-week", "", {}, "week:2026-12-20"],
    ["phone-lists", "", { list: "lessons" }, "list:notes"],
    ["phone-lists", "", {}, "list:todos"],
    ["phone-calendar", "", {}, "phone-calendar"],
  ])("names the page of %s %s %o", (name, date, query, key) => {
    const params = date === "" ? {} : { date };

    expect(pageKeyOf({ name, params, query }, TODAY)).toBe(key);
  });
});

describe("swipeStep", () => {
  it.each([
    ["short of half", -180, 0, 0],
    ["past half, leftward", -220, 0, 1],
    ["past half, rightward", 220, 0, -1],
    ["flicked on", -20, -0.4, 1],
    ["flicked back past half", -300, 0.4, 0],
    ["not moved", 0, 1, 0],
  ])("goes right for one %s", (_case, dx, speed, step) => {
    expect(swipeStep(dx, speed, 400)).toBe(step);
  });
});

describe("shownOffset", () => {
  it("follows the finger, and gives only a little past the last", () => {
    const found = sides("phone-lists", { list: "notes" })!;

    expect([shownOffset(100, found), shownOffset(-100, found)]).toEqual([
      100, -20,
    ]);
  });
});
