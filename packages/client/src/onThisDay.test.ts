// Guards the "ago" links: a near-miss day shown as "a month ago" opens the
// wrong memory with nothing to say it is wrong.
import { describe, expect, it } from "vitest";
import { onThisDay } from "./onThisDay";

describe("onThisDay", () => {
  it("finds a month ago and earlier years, newest first", () => {
    const dates = [
      "2024-12-24",
      "2026-11-24",
      "2025-12-24",
      "2026-12-24",
      "2027-12-24",
      "2026-11-23",
      "2025-11-24",
    ];

    expect(onThisDay(dates, "2026-12-24")).toEqual([
      { date: "2026-11-24", label: "a month ago" },
      { date: "2025-12-24", label: "a year ago" },
      { date: "2024-12-24", label: "2 years ago" },
    ]);
  });

  it("reaches back a month across a year", () => {
    expect(onThisDay(["2026-12-05"], "2027-01-05")).toEqual([
      { date: "2026-12-05", label: "a month ago" },
    ]);
  });

  it("has no month ago where the month before is shorter", () => {
    expect(onThisDay(["2026-02-28"], "2026-03-31")).toEqual([]);
  });

  it("matches February 29 only with February 29", () => {
    const dates = ["2027-02-28", "2024-02-29"];

    expect(onThisDay(dates, "2028-02-29")).toEqual([
      { date: "2024-02-29", label: "4 years ago" },
    ]);
  });
});
