// A wrong time or ring is saved with no error, and rings wrong or never.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import {
  isCount,
  isRingPast,
  nextDayLine,
  nextQuarterHour,
  notifyChoices,
  repeatWords,
  weeklyWords,
} from "./formValues";

describe("nextQuarterHour", () => {
  it("is always ahead", () => {
    expect(nextQuarterHour(13 * 60)).toBe("13:15");
    expect(nextQuarterHour(13 * 60 + 14)).toBe("13:15");
    expect(nextQuarterHour(13 * 60 + 46)).toBe("14:00");
    expect(nextQuarterHour(0)).toBe("00:15");
  });

  it("stays in the day", () => {
    expect(nextQuarterHour(23 * 60 + 40)).toBe("23:45");
    expect(nextQuarterHour(23 * 60 + 59)).toBe("23:45");
  });
});

describe("nextDayLine", () => {
  it("says the length of one that ends the next day", () => {
    expect(nextDayLine("20:00", "03:00")).toBe("7 h, ends the next day");
  });

  it("says nothing of any other", () => {
    expect(nextDayLine("13:00", "14:15")).toBe("");
    expect(nextDayLine("13:00", "13:00")).toBe("");
    expect(nextDayLine("13:00", "")).toBe("");
  });
});

describe("notifyChoices", () => {
  const labels = (kept: number | null) =>
    notifyChoices(kept).map((choice) => choice.label);

  it("keeps a number that isn't a choice, in its place", () => {
    expect(labels(20).slice(3, 6)).toEqual([
      "15 minutes before",
      "20 minutes before",
      "30 minutes before",
    ]);
    expect(labels(120)).toContain("2 hours before");
  });

  it("adds none for a usual one", () => {
    expect(labels(60)).toEqual(labels(null));
    expect(labels(0)[0]).toBe("At start");
    expect(labels(null).at(-1)).toBe("1 day before");
  });
});

describe("isRingPast", () => {
  const now = DateTime.fromISO("2026-12-27T13:00");

  it("counts the minutes before the start", () => {
    expect(isRingPast("2026-12-27", "13:10", 5, now)).toBe(false);
    expect(isRingPast("2026-12-27", "13:10", 10, now)).toBe(true);
    expect(isRingPast("2026-12-28", "12:00", 24 * 60, now)).toBe(true);
  });
});

describe("repeatWords", () => {
  it("names one, several, and counting from done", () => {
    expect(repeatWords(1, "week", false)).toBe("Every week");
    expect(repeatWords(10, "day", false)).toBe("Every 10 days");
    expect(repeatWords(2, "month", true)).toBe(
      "Every 2 months after it's done",
    );
  });
});

describe("isCount", () => {
  it("takes 1 to 999, whole", () => {
    expect(["1", " 10 ", "999"].every(isCount)).toBe(true);
    expect(["", "0", "1000", "1.5", "-2"].some(isCount)).toBe(false);
  });
});

describe("weeklyWords", () => {
  it("names the days", () => {
    expect(weeklyWords(1, [1, 3])).toBe("Every week on Mon, Wed");
    expect(weeklyWords(2, [1, 2, 3, 4, 5, 6, 7])).toBe(
      "Every 2 weeks on every day",
    );
  });
});
