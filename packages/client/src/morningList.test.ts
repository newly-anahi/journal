// Guards what reaches the lock screen: a shared id silently replaces a list, and
// a wrong day or a done todo shows with no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Task } from "./api";
import { toMorningNotifications } from "./morningList";

const setting = { time: "08:00", on: true };
const early = DateTime.fromISO("2026-12-24T07:00", { zone: "utc" });
const late = DateTime.fromISO("2026-12-24T09:00", { zone: "utc" });

const task = (
  text: string,
  plannedDate: string,
  doneDate: string | null = null,
): Task => {
  const created_at = "2026-12-24T10:00:00.000Z";
  return {
    id: text,
    text,
    done_date: doneDate,
    planned_date: plannedDate,
    description: null,
    location: null,
    checklist: [],
    created_at,
  };
};

const days = (now: DateTime, tasks: Task[]) =>
  toMorningNotifications(tasks, setting, now).map((n) =>
    DateTime.fromJSDate(n.schedule!.at!, { zone: "utc" }).toISODate(),
  );

describe("toMorningNotifications", () => {
  // Carried over, so it's on every morning until 2026-12-30.
  const daily = task("call", "2026-12-24");
  const later = task("pay", "2026-12-31");

  it("gives seven mornings ids of their own, apart from today's", () => {
    const tasks = [daily, later];
    const ids = (now: DateTime) =>
      toMorningNotifications(tasks, setting, now).map((n) => n.id);

    expect(new Set(ids(early)).size).toBe(7);
    expect(ids(late)).not.toContain(ids(early)[0]);
    expect(ids(early).every((id) => id >= 1 && id <= 8)).toBe(true);
  });

  it("leaves out today once its time has passed", () => {
    expect(days(early, [daily, later]).at(0)).toBe("2026-12-24");
    expect(days(late, [daily, later]).at(0)).toBe("2026-12-25");
    expect(days(late, [daily, later]).at(-1)).toBe("2026-12-31");
  });

  it("lists the day's own todos before the left-over ones", () => {
    const tasks = [task("old\ntext", "2026-12-22"), daily];

    const [first] = toMorningNotifications(tasks, setting, early);

    expect(first).toMatchObject({
      title: "2 todos today",
      body: "call, old text",
      largeBody: "call\nold text",
    });
  });

  it("leaves out a day with no todo", () => {
    expect(days(early, [later])).toEqual([]);
    expect(days(late, [later])).toEqual(["2026-12-31"]);
  });

  it("leaves out a done todo", () => {
    const done = task("done", "2026-12-24", "2026-12-24");

    expect(days(early, [done])).toEqual([]);
  });
});
