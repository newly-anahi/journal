// Guards the week's edges: a Sunday counted into the next week, or a week cut at
// New Year, would show a wrong count with no error.
import { describe, expect, it } from "vitest";
import { countDoneInWeek, weekOf } from "./habitWeek";

describe("weekOf", () => {
  it("starts on the day itself for a Monday", () => {
    const week = weekOf("2026-12-21");

    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-12-21");
    expect(week[6]).toBe("2026-12-27");
  });

  it("ends on the day itself for a Sunday", () => {
    const week = weekOf("2026-12-27");

    expect(week[0]).toBe("2026-12-21");
    expect(week[6]).toBe("2026-12-27");
  });

  it("spans a year boundary", () => {
    expect(weekOf("2027-01-01")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
});

describe("countDoneInWeek", () => {
  it("counts only the days of that week", () => {
    const doneDates = ["2026-12-20", "2026-12-21", "2026-12-27", "2026-12-28"];

    expect(countDoneInWeek(doneDates, "2026-12-24")).toBe(2);
  });

  it("counts both sides of New Year in one week", () => {
    const doneDates = ["2026-12-31", "2027-01-01"];

    expect(countDoneInWeek(doneDates, "2026-12-28")).toBe(2);
  });
});
