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
  planTasks,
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
    [
      "two todos",
      "Look",
      [call, task("go", "2026-12-24")],
      [],
      "2 to do: call, go",
    ],
    ["one of each", "Look", [call], ["Floss"], "2 to do: call, Floss"],
    ["only what its name says", "call", [call], [], ""],
  ])("lists %s under the name", (_case, name, tasks, habitIds, body) => {
    const list = [notification({ name, todos: true, habitIds })];

    const [first] = planListed(list, tasks, [habit("Floss")], early);

    expect(first).toMatchObject({ title: name, body });
  });

  it.each([
    [[], "3 to do: Floss, Pills, Stretch", "Floss\nPills\nStretch"],
    [["2026-12-24"], "2 to do: Floss, Pills", "Floss\nPills"],
  ])(
    "counts what's left, Stretch done on %j",
    (done_dates, body, largeBody) => {
      const habits = [
        habit("Pills"),
        habit("Stretch", { done_dates }),
        habit("Floss"),
      ];
      const habitIds = habits.map((h) => h.id);
      const list = [notification({ habitIds })];

      const [first] = planListed(list, [], habits, early);

      expect(first).toMatchObject({ body, largeBody });
    },
  );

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

const ownEvent = (
  number: number,
  fields: Partial<JournalEvent> = {},
): JournalEvent => ({
  id: String(number),
  number,
  name: "Dentist",
  description: null,
  location: null,
  start_date: "2026-12-24",
  time: "08:00",
  minutes: 60,
  notify_minutes: 0,
  end_date: null,
  repeat: null,
  until_date: null,
  skipped_dates: [],
  ...fields,
});
const weeklyOn = (...days: number[]): JournalEvent["repeat"] => {
  return { every: 1, unit: "week", days };
};
const timedTask = (number: number, fields: Partial<Task> = {}): Task => ({
  ...task("Post", "2026-12-24"),
  number,
  timing: { time: "08:00", minutes: 30, notify_minutes: 0 },
  ...fields,
});
const days = (planned: ReturnType<typeof planTasks>) =>
  planned.map((n) =>
    DateTime.fromJSDate(n.schedule!.at!, { zone: "utc" }).toISODate(),
  );

describe("planEvents", () => {
  const ids = (events: JournalEvent[], now = early) =>
    planEvents(events, now).map((n) => n.id);

  it("plans each one ahead under its number", () => {
    const planned = planEvents([ownEvent(3)], early);

    expect(planned).toEqual([
      {
        id: 300,
        title: "Dentist",
        body: "",
        schedule: {
          at: new Date("2026-12-24T08:00:00Z"),
          allowWhileIdle: true,
        },
        extra: { kind: "event", id: expect.any(String), day: "2026-12-24" },
      },
    ]);
  });

  it("plans none that's past, started, silent or all day", () => {
    const events = [
      ownEvent(1, { start_date: "2026-12-23" }),
      ownEvent(2, { time: "09:00" }),
      ownEvent(3, { notify_minutes: null }),
      ownEvent(4, { start_date: "2027-03-01" }),
      ownEvent(5, { time: null, minutes: null, notify_minutes: null }),
    ];

    expect(ids(events, late)).toEqual([400]);
  });

  it("plans a weekly one's days of the next fourteen", () => {
    // Mondays and Thursdays, today's past, ending in the second week.
    const weekly = ownEvent(1, {
      repeat: weeklyOn(1, 4),
      until_date: "2027-01-04",
    });

    expect(days(planEvents([weekly], late))).toEqual([
      "2026-12-28",
      "2026-12-31",
      "2027-01-04",
    ]);
  });

  it("starts a later weekly one on its first day", () => {
    const weekly = ownEvent(1, {
      start_date: "2026-12-30",
      repeat: weeklyOn(1),
    });

    expect(days(planEvents([weekly], early))).toEqual(["2027-01-04"]);
  });

  it("rings ahead of the start, saying the time, none past", () => {
    const events = [
      ownEvent(1, { time: "13:00", notify_minutes: 10 }),
      // Still ahead, but its ring isn't.
      ownEvent(2, { time: "09:05", notify_minutes: 10 }),
    ];

    const planned = planEvents(events, late);

    expect(planned.map((n) => [n.id, n.title, n.schedule!.at])).toEqual([
      [100, "Dentist, 1:00 PM", new Date("2026-12-24T12:50:00Z")],
    ]);
  });

  it("counts a ring the day before, under the event's own day", () => {
    const daily = ownEvent(1, {
      repeat: { every: 1, unit: "day", days: null },
      notify_minutes: 1440,
    });

    const planned = planEvents([daily], early);
    const atStart = planEvents([{ ...daily, notify_minutes: 0 }], early);

    // The one on the 25th rings on the 24th.
    expect(days(planned).at(0)).toBe("2026-12-24");
    expect(days(planned).at(-1)).toBe("2027-01-06");
    expect(planned[0]!.id).toBe(atStart[1]!.id);
  });

  it.each([
    // The clock goes forward, then back.
    ["2027-03-13T12:00", ["2027-03-14T13:00:00Z", "2027-03-15T13:00:00Z"]],
    ["2026-10-31T12:00", ["2026-11-01T14:00:00Z", "2026-11-02T14:00:00Z"]],
  ])("keeps the time on the clock after %s", (from, expected) => {
    const now = DateTime.fromISO(from, { zone: "America/New_York" });
    const weekly = ownEvent(1, {
      start_date: "2026-10-01",
      time: "09:00",
      repeat: weeklyOn(...ALL_DAYS),
    });

    const planned = planEvents([weekly], now);

    expect(planned.slice(0, 2).map((n) => n.schedule!.at)).toEqual(
      expected.map((at) => new Date(at)),
    );
    expect(new Set(planned.map((n) => n.id)).size).toBe(14);
  });
});

describe("planTasks", () => {
  it("plans an open one ahead, and no ticked, silent or undated one", () => {
    const silent = { time: "08:00", minutes: 30, notify_minutes: null };
    const tasks = [
      timedTask(1),
      timedTask(2, { done_date: "2026-12-24" }),
      timedTask(3, { timing: silent }),
      timedTask(4, { timing: null }),
      timedTask(5, { planned_date: "2026-12-23" }),
    ];

    const planned = planTasks(tasks, early);

    expect(planned.map((n) => [n.id, n.title])).toEqual([[170, "Post"]]);
  });

  it("rings ahead of its time, saying the time, none past", () => {
    const at = (time: string) => ({ time, minutes: 30, notify_minutes: 60 });
    const tasks = [
      timedTask(1, { timing: at("10:30") }),
      timedTask(2, { timing: at("09:30") }),
    ];

    const planned = planTasks(tasks, late);

    expect(planned.map((n) => [n.title, n.schedule!.at])).toEqual([
      ["Post, 10:30 AM", new Date("2026-12-24T09:30:00Z")],
    ]);
  });
});

describe("the ids", () => {
  const run = habit("Run");
  // Every kind under one number.
  const all = [
    ...planNameAlone([notification({})], []),
    ...planListed([notification({ habitIds: ["Run"] })], [], [run], early),
    ...planEvents(
      [ownEvent(1), ownEvent(1, { repeat: weeklyOn(...ALL_DAYS) })],
      early,
    ),
    ...planTasks([timedTask(1)], early),
  ];

  it("are never shared", () => {
    expect(all).toHaveLength(7 + 14 + 1 + 14 + 1);
    expect(new Set(all.map((n) => n.id)).size).toBe(all.length);
  });

  it("tell Lock which name a todo or a habit", () => {
    const places = [...Array(100).keys()].filter((id) => isListedId(100 + id));
    const range = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => from + i);

    expect(places).toEqual([...range(10, 37), 70]);
  });
});
