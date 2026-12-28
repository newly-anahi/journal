// Guards a civil day from shifting by one in the user's own timezone: a
// "YYYY-MM-DD" entry date read in local time would show the wrong day with no
// error, only for people far from UTC.
import { afterEach, describe, expect, it } from "vitest";
import {
  formatDisplayDate,
  formatLength,
  formatTime,
  formatTimeRange,
  formatWeekdays,
  formatWeekOf,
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

describe("formatWeekOf", () => {
  const TODAY = "2026-12-24";

  it("leaves out today's year", () => {
    expect(formatWeekOf("2026-12-20", TODAY)).toBe("Week of 20 Dec");
  });

  it("names another year", () => {
    expect(formatWeekOf("2025-12-28", TODAY)).toBe("Week of 28 Dec 2025");
  });
});

describe("times", () => {
  it("shows AM and PM, noon and midnight included", () => {
    const times = ["00:00", "09:05", "12:00", "13:30"];

    expect(times.map(formatTime)).toEqual([
      "12:00 AM",
      "9:05 AM",
      "12:00 PM",
      "1:30 PM",
    ]);
  });

  it("says AM or PM once only when both ends share it that day", () => {
    const ranges = [
      formatTimeRange("13:30", "14:30"),
      formatTimeRange("11:30", "13:30"),
      formatTimeRange("23:00", "22:00"),
      formatTimeRange("08:00", ""),
    ];

    expect(ranges).toEqual([
      "1:30 \u2013 2:30 PM",
      "11:30 AM \u2013 1:30 PM",
      "11:00 PM \u2013 10:00 PM",
      "8:00 AM",
    ]);
  });
});
