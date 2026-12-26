// Guards what reaches the lock screen: a shared id silently replaces one, and a
// wrong day, a done todo or a met habit shows with no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Habit, Task } from "./api";
import { isListedId, planListed, planWords } from "./notificationPlan";
import { ALL_DAYS, type JournalNotification } from "./notifications";

// A Thursday.
const early = DateTime.fromISO("2026-12-24T07:00", { zone: "utc" });
const late = DateTime.fromISO("2026-12-24T09:00", { zone: "utc" });

const notification = (
  fields: Partial<JournalNotification>,
): JournalNotification => ({
  id: 1,
  time: "08:00",
  days: ALL_DAYS,
  on: true,
  words: "",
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

describe("planWords", () => {
  it("repeats weekly on each day, counted from Sunday", () => {
    const planned = planWords([notification({ words: "Water", days: [1, 7] })]);

    expect(planned.map((n) => [n.id, n.schedule?.on?.weekday])).toEqual([
      [101, 2],
      [107, 1],
    ]);
    expect(planned.every((n) => !isListedId(n.id))).toBe(true);
  });

  it("leaves out one that is off or lists things", () => {
    const list = [
      notification({ words: "off", on: false }),
      notification({ words: "todos", todos: true }),
      notification({ words: "habits", habitIds: ["Floss"] }),
    ];

    expect(planWords(list)).toEqual([]);
  });
});

describe("planListed", () => {
  const todos = [notification({ todos: true })];
  // Carried over, so it's on every morning until 2026-12-30.
  const call = task("call", "2026-12-24");
  const pay = task("pay", "2027-01-05");

  it("gives each day an id of its own, apart from today's", () => {
    const list = [notification({ words: "Look", todos: true })];
    const ids = (now: DateTime) =>
      planListed(list, [], [], now).map((n) => n.id);

    expect(new Set(ids(early)).size).toBe(14);
    expect(ids(late)).not.toContain(ids(early)[0]);
    expect(ids(early).every(isListedId)).toBe(true);
    expect(dates(planListed(list, [], [], late))[0]).toBe("2026-12-25");
  });

  it("fires only on its days", () => {
    const list = [notification({ words: "Look", todos: true, days: [4] })];

    expect(dates(planListed(list, [], [], early))).toEqual([
      "2026-12-24",
      "2026-12-31",
    ]);
  });

  it("leaves out a day with nothing to list and no words", () => {
    const planned = planListed(todos, [pay], [], early);

    expect(dates(planned)[0]).toBe("2027-01-05");
  });

  it("never lists a todo with no day, or a done one", () => {
    const tasks = [
      task("someday", null),
      task("done", "2026-12-24", "2026-12-24"),
    ];

    expect(planListed(todos, tasks, [], early)).toEqual([]);
  });

  it.each([
    ["one thing", "", [call], [], "call", ""],
    [
      "two todos",
      "",
      [call, task("go", "2026-12-24")],
      [],
      "2 todos",
      "call, go",
    ],
    ["one of each", "", [call], ["Floss"], "1 todo, 1 habit", "call, Floss"],
    ["words and one thing", "Look", [call], [], "Look", "call"],
  ])("names %s", (_name, words, tasks, habitIds, title, body) => {
    const list = [notification({ words, todos: true, habitIds })];

    const [first] = planListed(list, tasks, [habit("Floss")], early);

    expect(first).toMatchObject({ title, body });
  });

  it("leaves a habit out from the day its week is met until Sunday", () => {
    const list = [notification({ habitIds: ["Run"] })];
    const run = habit("Run", {
      times_per_week: 1,
      done_dates: ["2026-12-23"],
      weeks: [{ start_date: "2026-12-20", times_per_week: 1 }],
    });

    expect(dates(planListed(list, [], [run], early))[0]).toBe("2026-12-27");
  });

  it("asks a week not opened yet for the habit's number now", () => {
    const list = [notification({ habitIds: ["Run"] })];
    const run = habit("Run", {
      times_per_week: 1,
      done_dates: ["2026-12-28"],
    });

    const days = dates(planListed(list, [], [run], early));

    expect(days).not.toContain("2026-12-29");
    expect(days).toContain("2027-01-03");
  });

  it("never lists a stopped or deleted habit", () => {
    const list = [notification({ habitIds: ["Run", "gone"] })];
    const run = habit("Run", { active: false });

    expect(planListed(list, [], [run], early)).toEqual([]);
  });
});
