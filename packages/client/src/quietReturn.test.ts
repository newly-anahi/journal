// Guards the quiet screen's day: one that shows on a normal day, or comes back
// after "Show everything", stands between the owner and the journal.
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import {
  dismissQuiet,
  isStoredQuietState,
  NEVER_OPENED,
  openOn,
  type QuietState,
  stepHabit,
} from "./quietReturn";

const openedOn = (day: string): QuietState => {
  return { ...NEVER_OPENED, openedOn: day };
};

describe("openOn", () => {
  it("is not a return on the first open", () => {
    const { next, quiet } = openOn(NEVER_OPENED, "2026-07-04");

    expect(quiet).toBe(false);
    expect(next).toEqual(openedOn("2026-07-04"));
  });

  it("is not a return 2 days after the last open", () => {
    expect(openOn(openedOn("2026-07-01"), "2026-07-03").quiet).toBe(false);
  });

  it("is a return 3 days after the last open", () => {
    const { next, quiet } = openOn(openedOn("2026-07-01"), "2026-07-04");

    expect(quiet).toBe(true);
    expect(next.quietOn).toBe("2026-07-04");
  });

  it("counts calendar days across a month and a clock change", () => {
    expect(openOn(openedOn("2026-03-28"), "2026-03-31").quiet).toBe(true);
    expect(openOn(openedOn("2026-03-29"), "2026-03-31").quiet).toBe(false);
  });

  it("stays quiet when reopened the same day", () => {
    const first = openOn(openedOn("2026-07-01"), "2026-07-04");

    expect(openOn(first.next, "2026-07-04").quiet).toBe(true);
  });

  it("stays dismissed when reopened the same day", () => {
    const first = openOn(openedOn("2026-07-01"), "2026-07-04");

    expect(openOn(dismissQuiet(first.next), "2026-07-04").quiet).toBe(false);
  });

  it("opens normally the day after", () => {
    const first = openOn(openedOn("2026-07-01"), "2026-07-04");
    const { next, quiet } = openOn(first.next, "2026-07-05");

    expect(quiet).toBe(false);
    expect(next.quietOn).toBeNull();
  });

  it("is not a return when the stored day is in the future", () => {
    const { next, quiet } = openOn(openedOn("2026-07-20"), "2026-07-04");

    expect(quiet).toBe(false);
    expect(next.openedOn).toBe("2026-07-04");
  });
});

describe("isStoredQuietState", () => {
  it("reads a stored state", () => {
    expect(isStoredQuietState(JSON.stringify(NEVER_OPENED))).toBe(true);
    expect(isStoredQuietState(JSON.stringify(openedOn("2026-07-04")))).toBe(
      true,
    );
  });

  it.each([
    "",
    "not json",
    "null",
    "{}",
    JSON.stringify(openedOn("yesterday")),
    JSON.stringify(openedOn("2026-02-30")),
  ])("rejects %j", (value) => {
    expect(isStoredQuietState(value)).toBe(false);
  });
});

describe("stepHabit", () => {
  const habit = (id: string, minimum: string | null, done: string[]): Habit => {
    return {
      id,
      text: id,
      minimum,
      times_per_week: 1,
      done_dates: done,
    } as Habit;
  };

  it("takes the first habit with a minimum not ticked today", () => {
    const habits = [
      habit("stretch", null, []),
      habit("read", "one page", ["2026-07-04"]),
      habit("walk", "to the corner", ["2026-07-03"]),
      habit("draw", "one line", []),
    ];

    expect(stepHabit(habits, "2026-07-04")?.id).toBe("walk");
  });

  it("finds none without an unticked minimum", () => {
    const habits = [
      habit("stretch", null, []),
      habit("read", "one page", ["2026-07-04"]),
    ];

    expect(stepHabit(habits, "2026-07-04")).toBeUndefined();
  });
});
