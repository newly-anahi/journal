// Guards what reaches the lock screen: a shared id silently replaces one, and a
// wrong day, a done todo or a met habit shows with no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Habit, JournalEvent, Task } from "./api";
import {
  isListedId,
  planEvents,
  planListed,
  planNameAlone,
} from "./notificationPlan";
import { ALL_DAYS, type JournalNotification } from "./notifications";

// A Thursday.
const early = DateTime.fromISO("2026-12-24T07:00", { zone: "utc" });
const late = DateTime.fromISO("2026-12-24T09:00", { zone: "utc" });

const notification = (
  fields: Partial<JournalNotification>,
): JournalNotification => ({
  id: "a",
  number: 1,
  time: "08:00",
  days: ALL_DAYS,
  notifies: true,
  name: "Morning",
  minutes: null,
  todos: false,
  habitIds: [],
  ...fields,
});

const task = (
  text: string,
  plannedDate: string | null,
  doneDate: string | null = null,
): Task => ({
  id: text,
  text,
  done_date: doneDate,
  planned_date: plannedDate,
  description: null,
  location: null,
  checklist: [],
  repeat: null,
  timing: null,
  number: 1,
  created_at: "2026-12-24T10:00:00.000Z",
});

const habit = (text: string, fields: Partial<Habit> = {}): Habit => ({
  id: text,
  text,
  minimum: null,
  times_per_week: 7,
  active: true,
  done_dates: [],
  weeks: [],
  ...fields,
});

const dates = (planned: ReturnType<typeof planListed>) =>
  planned.map((n) =>
    DateTime.fromJSDate(n.schedule!.at!, { zone: "utc" }).toISODate(),
  );

// The days whose notification lists something.
const listingDates = (planned: ReturnType<typeof planListed>) =>
  dates(planned.filter((n) => n.body !== ""));

describe("planNameAlone", () => {
  it("repeats weekly on each day, counted from Sunday", () => {
    const list = [notification({ name: "Water", days: [1, 7] })];
    const planned = planNameAlone(list, []);

    expect(planned.map((n) => [n.id, n.schedule?.on?.weekday])).toEqual([
      [101, 2],
      [107, 1],
    ]);
    expect(planned.every((n) => !isListedId(n.id))).toBe(true);
  });

  it("leaves out one that is off or lists things", () => {
    const list = [
      notification({ notifies: false }),
      notification({ todos: true }),
      notification({ habitIds: ["Floss"] }),
    ];

    expect(planNameAlone(list, [habit("Floss")])).toEqual([]);
  });

  it("takes one whose habits are all stopped or deleted", () => {
    const list = [notification({ habitIds: ["Run", "gone"] })];
    const habits = [habit("Run", { active: false })];

    expect(planNameAlone(list, habits)).toHaveLength(7);
    expect(planListed(list, [], habits, early)).toEqual([]);
  });
});

describe("planListed", () => {
  const todos = [notification({ todos: true })];
  // Carried over, so it's on every morning until 2026-12-30.
  const call = task("call", "2026-12-24");
  const pay = task("pay", "2027-01-05");

  it("gives each day an id of its own, apart from today's", () => {
    const ids = (now: DateTime) =>
      planListed(todos, [], [], now).map((n) => n.id);

    expect(new Set(ids(early)).size).toBe(14);
    expect(ids(late)).not.toContain(ids(early)[0]);
    expect(ids(early).every(isListedId)).toBe(true);
    expect(dates(planListed(todos, [], [], late))[0]).toBe("2026-12-25");
  });

  it("fires only on its days", () => {
    const list = [notification({ todos: true, days: [4] })];

    expect(dates(planListed(list, [], [], early))).toEqual([
      "2026-12-24",
      "2026-12-31",
    ]);
  });

  it("fires with its name alone on a day with nothing left to list", () => {
    const list = [notification({ name: "Take pills", todos: true })];

    const bodies = planListed(list, [], [], early).map((n) => n.body);

    expect(bodies).toEqual(Array(14).fill(""));
    expect(listingDates(planListed(todos, [pay], [], early))[0]).toBe(
      "2027-01-05",
    );
  });

  it("never lists a todo with no day, or a done one", () => {
    const tasks = [
      task("someday", null),
      task("done", "2026-12-24", "2026-12-24"),
    ];

    expect(listingDates(planListed(todos, tasks, [], early))).toEqual([]);
  });

  it.each([
    ["one thing", "Look", [call], [], "call"],
    ["two todos", "Look", [call, task("go", "2026-12-24")], [], "call, go"],
    ["one of each", "Look", [call], ["Floss"], "call, Floss"],
    ["only what its name says", "call", [call], [], ""],
  ])("lists %s under the name", (_case, name, tasks, habitIds, body) => {
    const list = [notification({ name, todos: true, habitIds })];

    const [first] = planListed(list, tasks, [habit("Floss")], early);

    expect(first).toMatchObject({ title: name, body });
  });

  it("leaves a habit out from the day its week is met until Sunday", () => {
    const list = [notification({ habitIds: ["Run"] })];
    const run = habit("Run", {
      times_per_week: 1,
      done_dates: ["2026-12-23"],
      weeks: [{ start_date: "2026-12-20", times_per_week: 1 }],
    });

    const planned = planListed(list, [], [run], early);

    expect(listingDates(planned)[0]).toBe("2026-12-27");
  });

  it("asks a week not opened yet for the habit's number now", () => {
    const list = [notification({ habitIds: ["Run"] })];
    const run = habit("Run", {
      times_per_week: 1,
      done_dates: ["2026-12-28"],
    });

    const days = listingDates(planListed(list, [], [run], early));

    expect(days).not.toContain("2026-12-29");
    expect(days).toContain("2027-01-03");
  });
});

describe("planEvents", () => {
  const block = (
    number: number,
    fields: Partial<JournalEvent> = {},
  ): JournalEvent => ({
    id: String(number),
    number,
    name: "Dentist",
    start_date: "2026-12-24",
    time: "08:00",
    minutes: 60,
    notifies: true,
    habit_id: null,
    end_date: null,
    days: null,
    until_date: null,
    ...fields,
  });
  const ids = (blocks: JournalEvent[], now = early) =>
    planEvents(blocks, now).map((n) => n.id);

  it("plans each one ahead, under an id no notification has", () => {
    const planned = planEvents([block(3)], early);
    const weekly = planNameAlone([notification({ number: 3 })], []);

    expect(planned).toEqual([
      {
        id: 300,
        title: "Dentist",
        body: "",
        schedule: {
          at: new Date("2026-12-24T08:00:00Z"),
          allowWhileIdle: true,
        },
      },
    ]);
    expect(isListedId(300)).toBe(false);
    expect(weekly.map((n) => n.id)).not.toContain(300);
  });

  it("plans none that's past, started or silent", () => {
    const blocks = [
      block(1, { start_date: "2026-12-23" }),
      block(2, { time: "09:00" }),
      block(3, { notifies: false }),
      block(4, { start_date: "2027-03-01" }),
    ];

    expect(ids(blocks, late)).toEqual([400]);
  });

  it("keeps the time on the clock the day that changes", () => {
    const now = DateTime.fromISO("2027-03-13T12:00", {
      zone: "America/New_York",
    });
    const [planned] = planEvents(
      [block(1, { start_date: "2027-03-14", time: "09:00" })],
      now,
    );

    // 09:00 there is 13:00 UTC once the clock went forward.
    expect(planned!.schedule!.at).toEqual(new Date("2027-03-14T13:00:00Z"));
  });
});
