// Guards when a repeating todo comes back: a wrong date is wrong silently.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import { nextRepeatDate, type RepeatUnit } from "./next-repeat-date";

const day = (iso: string) => DateTime.fromISO(iso, { zone: "utc" });

// `on` null counts from the day it's done.
const next = (
  every: number,
  unit: RepeatUnit,
  on: string | null,
  done: string,
  monthDay: number | null = null,
) => {
  const repeat = {
    every,
    unit,
    on: on === null ? null : day(on),
    monthDay,
  };
  return nextRepeatDate(repeat, day(done)).toISODate();
};

describe("counted from the day it's done", () => {
  it("adds the units to that day", () => {
    expect(next(10, "day", null, "2026-12-26")).toBe("2027-01-05");
    expect(next(2, "week", null, "2026-12-26")).toBe("2027-01-09");
    expect(next(1, "month", null, "2027-01-31")).toBe("2027-02-28");
  });
});

describe("on fixed dates", () => {
  it("comes back to the 31st after February", () => {
    expect(next(1, "month", "2027-01-31", "2027-01-31", 31)).toBe("2027-02-28");
    expect(next(1, "month", "2027-02-28", "2027-02-28", 31)).toBe("2027-03-31");
  });

  it("skips what was missed", () => {
    // Two weeks late on the Monday the 7th.
    expect(next(1, "week", "2026-12-07", "2026-12-21")).toBe("2026-12-28");
  });

  it("keeps the later dates when done early", () => {
    expect(next(1, "week", "2026-12-28", "2026-12-21")).toBe("2027-01-04");
  });

  it("goes to the one after when done on the next date", () => {
    expect(next(1, "week", "2026-12-07", "2026-12-14")).toBe("2026-12-21");
  });

  it("takes a leap day, and the 28th in other years", () => {
    expect(next(1, "month", "2028-01-31", "2028-01-31", 31)).toBe("2028-02-29");
    expect(next(12, "month", "2028-02-29", "2028-02-29", 29)).toBe(
      "2029-02-28",
    );
    expect(next(1, "day", "2028-02-28", "2028-02-28")).toBe("2028-02-29");
  });
});
