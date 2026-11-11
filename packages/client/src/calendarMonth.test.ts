// Guards the grid's alignment: a wrong Monday offset or week count would put a
// day under the wrong weekday, or drop one, with no error.
import { describe, expect, it } from "vitest";
import { buildMonthGrid, readMonthParam, shiftMonth } from "./calendarMonth";

const flatten = (month: string) => buildMonthGrid(month).flat();

describe("buildMonthGrid", () => {
  it("starts weeks on Monday and pads with the previous month", () => {
    // November 2026 starts on a Sunday: six leading days from October.
    const grid = buildMonthGrid("2026-11");

    expect(grid[0]?.[0]?.date).toBe("2026-10-26");
    expect(grid[0]?.[6]).toMatchObject({ date: "2026-11-01", inMonth: true });
    expect(grid[0]?.slice(0, 6).every((d) => !d.inMonth)).toBe(true);
    expect(grid).toHaveLength(6);
  });

  it("needs no leading padding when the month starts on Monday", () => {
    // June 2026 starts on a Monday and has 30 days: five rows, two trailing days.
    const grid = buildMonthGrid("2026-06");

    expect(grid[0]?.[0]).toMatchObject({ date: "2026-06-01", inMonth: true });
    expect(grid).toHaveLength(5);
    expect(grid.at(-1)?.at(-1)).toMatchObject({
      date: "2026-07-05",
      inMonth: false,
    });
  });

  it("fits a 28-day February starting on Monday in four rows", () => {
    // February 2027 starts on a Monday.
    const grid = buildMonthGrid("2027-02");

    expect(grid).toHaveLength(4);
    expect(flatten("2027-02").every((d) => d.inMonth)).toBe(true);
  });

  it("includes the 29th in a leap February", () => {
    const days = flatten("2028-02").filter((d) => d.inMonth);

    expect(days).toHaveLength(29);
    expect(days.at(-1)?.date).toBe("2028-02-29");
  });

  it("has no 29th in a common February", () => {
    const days = flatten("2026-02").filter((d) => d.inMonth);

    expect(days).toHaveLength(28);
  });

  it("lists consecutive days with every in-month day once", () => {
    for (const month of ["2026-01", "2026-03", "2026-12", "2028-02"]) {
      const dates = flatten(month).map((d) => d.date);
      const unique = new Set(dates);

      expect(unique.size).toBe(dates.length);
      expect(dates.length % 7).toBe(0);
      expect(dates).toEqual([...dates].sort());
    }
  });
});

describe("month params", () => {
  it("rejects a month that is not a real YYYY-MM", () => {
    expect(readMonthParam("2026-13")).toBeUndefined();
    expect(readMonthParam("nope")).toBeUndefined();
    expect(readMonthParam(undefined)).toBeUndefined();
    expect(readMonthParam("2026-11")).toBe("2026-11");
  });

  it("rolls over a year boundary", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
