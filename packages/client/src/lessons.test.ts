// A wrong day's lesson shows no error.
import { describe, expect, it } from "vitest";

import { lessonOf } from "./lessons";

// Noon, so the device's calendar day is the same in any zone.
const lesson = (id: string, day: string) => ({
  id,
  created_at: `${day}T12:00:00`,
});

const days = (...ids: number[]) =>
  ids.map((n) => `2026-03-${String(n).padStart(2, "0")}`);

const shownOn = (dates: string[], lessons: ReturnType<typeof lesson>[]) =>
  dates.map((date) => lessonOf(date, lessons)?.id);

const firstThree = [
  lesson("b", "2026-03-01"),
  lesson("a", "2026-03-01"),
  lesson("c", "2026-03-01"),
];

describe("lessonOf", () => {
  it("has none without lessons or before the first", () => {
    expect(lessonOf("2026-03-01", [])).toBeUndefined();
    expect(lessonOf("2026-02-28", firstThree)).toBeUndefined();
  });

  it("shows every one once before a repeat", () => {
    expect(shownOn(days(1, 2, 3, 4, 5), firstThree)).toEqual([
      "a",
      "b",
      "c",
      "a",
      "b",
    ]);
  });

  it("counts one added today only from tomorrow", () => {
    const added = [...firstThree, lesson("0", "2026-03-02")];

    expect(lessonOf("2026-03-02", added)?.id).toBe("b");
    expect(lessonOf("2026-03-03", added)?.id).toBe("0");
  });

  it("fits one added midway in without an early repeat", () => {
    const added = [...firstThree, lesson("d", "2026-03-05")];

    expect(shownOn(days(5, 6, 7, 8, 9, 10), added)).toEqual([
      "b",
      "d",
      "c",
      "a",
      "b",
      "d",
    ]);
  });

  it("gives the same answer whatever order the list comes in", () => {
    const dates = days(1, 2, 3, 4);

    expect(shownOn(dates, [...firstThree].reverse())).toEqual(
      shownOn(dates, firstThree),
    );
  });
});
