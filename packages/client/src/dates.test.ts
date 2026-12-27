// Guards a civil day from shifting by one in the user's own timezone: a
// "YYYY-MM-DD" entry date read in local time would show the wrong day with no
// error, only for people far from UTC.
import { afterEach, describe, expect, it } from "vitest";
import {
  formatDisplayDate,
  formatLength,
  formatWeekdays,
  formatWeekDays,
} from "./dates";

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
      expect(formatDisplayDate("2026-01-01")).toBe("January 1, 2026");
    });
  },
);

describe("formatWeekdays", () => {
  const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const STARTS = [1, 2, 3, 4, 5, 6, 7];

  // `length` days in a row from `start`, across the week's end.
  const runOf = (start: number, length: number) =>
    Array.from({ length }, (_, ahead) => ((start - 1 + ahead) % 7) + 1);

  it.each(STARTS)("names every run starting on day %i", (start) => {
    for (const length of STARTS) {
      const names = runOf(start, length).map((day) => NAMES[day - 1]);
      let expected = names.join(", ");
      if (length >= 3) expected = `${names.at(0)}\u2013${names.at(-1)}`;
      if (length === 7) expected = "Every day";

      expect(formatWeekdays(runOf(start, length))).toBe(expected);
    }
  });

  it.each([
    [[5, 1, 3, 2], "Mon\u2013Wed, Fri"],
    [[1, 3], "Mon, Wed"],
    [[3, 4, 5, 7, 1], "Sun, Mon, Wed\u2013Fri"],
    [[2, 5, 6, 7], "Tue, Fri\u2013Sun"],
    [[3, 6, 7], "Wed, Sat, Sun"],
    [[1, 3, 4, 5, 6, 7], "Wed\u2013Mon"],
  ])("names %j as %s", (days, expected) => {
    expect(formatWeekdays(days)).toBe(expected);
  });
});

describe("formatLength", () => {
  it("names hours and minutes, leaving out a zero", () => {
    const lengths = [30, 60, 150, 1439].map(formatLength);

    expect(lengths).toEqual(["30 min", "1 h", "2 h 30 min", "23 h 59 min"]);
  });
});

describe("formatWeekDays", () => {
  const TODAY = "2026-12-24";

  it("names the month once inside one month", () => {
    expect(formatWeekDays("2026-12-20", TODAY)).toBe("20-26 Dec");
  });

  it("names both months across months", () => {
    expect(formatWeekDays("2026-11-29", TODAY)).toBe("29 Nov-5 Dec");
  });

  it("names both years across years", () => {
    expect(formatWeekDays("2026-12-27", TODAY)).toBe("27 Dec 2026-2 Jan 2027");
  });
});
