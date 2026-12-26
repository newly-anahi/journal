// Guards the grid's alignment: a wrong Sunday offset or week count would put a
// day under the wrong weekday, or drop one, with no error.
import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  favoriteEntries,
  monthEntries,
  readMonthParam,
  shiftMonth,
} from "./calendarMonth";

const flatten = (month: string) => buildMonthGrid(month).flat();

describe("buildMonthGrid", () => {
  it("starts weeks on Sunday and pads with the previous month", () => {
    // December 2026 starts on a Tuesday: two leading days from November.
    const grid = buildMonthGrid("2026-12");

    expect(grid[0]?.[0]?.date).toBe("2026-11-29");
    expect(grid[0]?.[2]).toMatchObject({ date: "2026-12-01", inMonth: true });
    expect(grid[0]?.slice(0, 2).every((d) => !d.inMonth)).toBe(true);
    expect(grid).toHaveLength(5);
  });

  it("needs no leading padding when the month starts on Sunday", () => {
    // November 2026 starts on a Sunday and has 30 days: five rows, five trailing.
    const grid = buildMonthGrid("2026-11");

    expect(grid[0]?.[0]).toMatchObject({ date: "2026-11-01", inMonth: true });
    expect(grid).toHaveLength(5);
    expect(grid.at(-1)?.at(-1)).toMatchObject({
      date: "2026-12-05",
      inMonth: false,
    });
  });

  it("fits a 28-day February starting on Sunday in four rows", () => {
    // February 2026 starts on a Sunday.
    const grid = buildMonthGrid("2026-02");

    expect(grid).toHaveLength(4);
    expect(flatten("2026-02").every((d) => d.inMonth)).toBe(true);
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

describe("monthEntries", () => {
  const entry = (entry_date: string, body: string | null = null) => ({
    entry_date,
    body,
  });
  const lineOf = (body: string | null) =>
    monthEntries([entry("2026-12-01", body)], "2026-12")[0]!.line?.text;

  it("takes the month's days, newest first", () => {
    const entries = [
      entry("2026-12-02"),
      entry("2026-11-30"),
      entry("2026-12-31"),
      entry("2025-12-15"),
    ];

    const days = monthEntries(entries, "2026-12").map(
      (r) => r.entry.entry_date,
    );

    expect(days).toEqual(["2026-12-31", "2026-12-02"]);
  });

  it("gives the first line with text, without its marks", () => {
    expect(lineOf("\n---\n## A walk\nmore")).toBe("A walk");
    expect(lineOf("> - *tired* today")).toBe("*tired* today");
    expect(lineOf("Slept - well")).toBe("Slept - well");
  });

  it("keeps a mark that markdown reads as text", () => {
    expect(lineOf("-5 degrees")).toBe("-5 degrees");
    expect(lineOf("#3 on the list")).toBe("#3 on the list");
    expect(lineOf("**Big** day")).toBe("**Big** day");
    expect(lineOf(">so quiet")).toBe("so quiet");
  });

  it("gives no line for no diary text", () => {
    expect(lineOf(null)).toBeUndefined();
    expect(lineOf("  \n# \n")).toBeUndefined();
  });
});

describe("favoriteEntries", () => {
  it("picks every marked day of any month, newest first", () => {
    const page = (entry_date: string, marked: boolean) => ({
      entry_date,
      body: null,
      marked,
    });
    const pages = [
      page("2025-03-04", true),
      page("2026-12-01", false),
      page("2026-11-30", true),
    ];

    const picked = favoriteEntries(pages, (p) => p.marked);

    expect(picked.map((row) => row.entry.entry_date)).toEqual([
      "2026-11-30",
      "2025-03-04",
    ]);
  });
});
