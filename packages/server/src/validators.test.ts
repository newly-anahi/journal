// Guards the civil-day rules: a date that shifts a day in the server's zone
// writes the wrong entry date, and year 0 would reach Postgres, which has none.
import { afterEach, describe, expect, it } from "vitest";
import {
  calendarDate,
  calendarDateToDateTime,
  weekStartDate,
} from "./validators";

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe.each(["Pacific/Kiritimati", "America/Los_Angeles"])(
  "in %s",
  (zone) => {
    it("parses a civil day to the same day", () => {
      process.env.TZ = zone;
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);

      const parsed = calendarDate.parse("2026-01-01");
      const dateTime = calendarDateToDateTime(parsed);

      expect(dateTime.toISODate()).toBe("2026-01-01");
      // Civil days are UTC midnight, matching what the DB parser returns; a
      // local-zone parse would still print the right day but compare unequal.
      expect(dateTime.zoneName).toBe("UTC");
      expect(dateTime.toISO()).toBe("2026-01-01T00:00:00.000Z");
    });
  },
);

describe("calendarDate", () => {
  it("rejects year 0", () => {
    expect(calendarDate.safeParse("0000-01-01").success).toBe(false);
  });

  it("accepts year 1", () => {
    expect(calendarDate.safeParse("0001-01-01").success).toBe(true);
  });
});

describe("weekStartDate", () => {
  it("accepts a Monday only", () => {
    expect(weekStartDate.safeParse("2026-12-21").success).toBe(true);
    expect(weekStartDate.safeParse("2026-12-22").success).toBe(false);
  });

  // A throw here would be a 500 instead of a 400.
  it("fails a non-date without throwing", () => {
    expect(weekStartDate.safeParse("next week").success).toBe(false);
  });
});
