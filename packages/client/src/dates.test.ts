// Guards a civil day from shifting by one in the user's own timezone: a
// "YYYY-MM-DD" entry date read in local time would show the wrong day with no
// error, only for people far from UTC.
import { afterEach, describe, expect, it } from "vitest";
import { formatDisplayDate, formatSidebarDate, formatWeekRange } from "./dates";

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe.each(["Pacific/Kiritimati", "America/Los_Angeles"])(
  "in %s",
  (zone) => {
    const useZone = () => {
      process.env.TZ = zone;
      // Proves the zone switch took effect, so the cases below mean something.
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    };

    it("shows a civil day as the same day", () => {
      useZone();

      expect(formatDisplayDate("2026-07-19")).toBe("July 19, 2026");
      expect(formatSidebarDate("2026-07-19")).toBe("Jul 19, 2026");
      expect(formatDisplayDate("2026-01-01")).toBe("January 1, 2026");
    });
  },
);

describe("formatWeekRange", () => {
  it("names the month once inside one month", () => {
    expect(formatWeekRange("2026-12-21")).toBe("Dec 21 – 27, 2026");
  });

  it("names both months across months", () => {
    expect(formatWeekRange("2026-11-30")).toBe("Nov 30 – Dec 6, 2026");
  });

  it("names both years across years", () => {
    expect(formatWeekRange("2026-12-28")).toBe("Dec 28, 2026 – Jan 3, 2027");
  });
});
