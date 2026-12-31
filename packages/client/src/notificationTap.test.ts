// Guards where a tap lands: a wrong place or a stale form shows with no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Habit, JournalEvent, Task } from "./api";
import { planEvents, planNameAlone, planTasks } from "./notificationPlan";
import { ALL_DAYS, type JournalNotification } from "./notifications";
import { isNewTap, readRang, readWidgetTap, tapPlace } from "./notificationTap";

const TODAY = "2026-12-24";

const event = (fields: Partial<JournalEvent> = {}): JournalEvent => ({
  id: "e",
  number: 1,
  name: "Dentist",
  start_date: TODAY,
  time: "09:00",
  minutes: 30,
  end_date: null,
  repeat: null,
  until_date: null,
  skipped_dates: [],
  location: null,
  description: null,
  notify_minutes: 0,
  ...fields,
});

const task = (fields: Partial<Task> = {}): Task => ({
  id: "t",
  text: "Post",
  done_date: null,
  planned_date: TODAY,
  description: null,
  location: null,
  checklist: [],
  repeat: null,
  timing: { time: "09:00", minutes: 30, notify_minutes: 0 },
  number: 1,
  created_at: "2026-12-24T10:00:00.000Z",
  ...fields,
});

const habit: Habit = {
  id: "h",
  text: "Floss",
  minimum: null,
  times_per_week: 7,
  active: true,
  done_dates: [],
  weeks: [],
};

const notification = (
  fields: Partial<JournalNotification> = {},
): JournalNotification => ({
  id: "n",
  number: 1,
  time: "09:00",
  days: ALL_DAYS,
  notifies: true,
  name: "Morning",
  minutes: null,
  todos: false,
  habitIds: [],
  ...fields,
});

const lists = (fields: Partial<Parameters<typeof tapPlace>[1]> = {}) => ({
  events: [],
  tasks: [],
  habits: [habit],
  notifications: [],
  ...fields,
});

const today = (row: unknown) => ({ screen: "today", row });
const calendar = (day: string, held: JournalEvent | null) => ({
  screen: "calendar",
  spot: { day, event: held },
});

describe("tapPlace", () => {
  const rangEvent = { kind: "event", id: "e", day: TODAY } as const;
  const rangTodo = { kind: "todo", id: "t" } as const;
  const rangNotification = { kind: "notification", id: "n" } as const;
  const daily = { every: 1, unit: "day" as const, days: null };

  it("opens an event on the day that rang", () => {
    const held = event();

    const place = tapPlace(rangEvent, lists({ events: [held] }), TODAY);

    expect(place).toEqual(calendar(TODAY, held));
  });

  it.each([
    ["deleted", []],
    ["moved", [event({ start_date: "2026-12-28" })]],
    ["skipped", [event({ repeat: daily, skipped_dates: [TODAY] })]],
  ])("opens the day alone for an event that's %s", (_, events) => {
    const place = tapPlace(rangEvent, lists({ events }), TODAY);

    expect(place).toEqual(calendar(TODAY, null));
  });

  it.each([
    ["open", [task()], { todoId: "t" }],
    ["deleted", [], null],
    ["done on an earlier day", [task({ done_date: "2026-12-23" })], null],
  ])("brings Today to a todo that's %s, if there", (_, tasks, row) => {
    expect(tapPlace(rangTodo, lists({ tasks }), TODAY)).toEqual(today(row));
  });

  // A repeating one never shows on Today before its day.
  it("opens the day of a todo planned for a later one", () => {
    const later = task({
      planned_date: "2026-12-25",
      repeat: { every: 1, unit: "month", on: null },
    });

    const place = tapPlace(rangTodo, lists({ tasks: [later] }), TODAY);

    expect(place).toEqual({ screen: "day", day: "2026-12-25" });
  });

  it.each([
    [
      "habits",
      [notification({ habitIds: ["h"], todos: true })],
      { section: "habits" },
    ],
    ["todos alone", [notification({ todos: true })], { section: "todos" }],
    ["a name alone", [notification()], null],
    ["nothing, being deleted", [], null],
  ])("brings Today to what one with %s lists", (_, notifications, row) => {
    const place = tapPlace(rangNotification, lists({ notifications }), TODAY);

    expect(place).toEqual(today(row));
  });
});

describe("isNewTap", () => {
  const storage = () => {
    const held = new Map<string, string>();

    return {
      getItem: (key: string) => held.get(key) ?? null,
      setItem: (key: string, value: string) => void held.set(key, value),
    };
  };
  const once = (at: string) => ({ id: 7, schedule: { at } });

  it("takes a one-off alarm's tap once, and its next ring's again", () => {
    const store = storage();
    const rang = once("2026-12-24T09:00:00.000Z");
    const next = once("2026-12-31T09:00:00.000Z");

    const taken = [rang, rang, next].map((tap) => isNewTap(tap, store));

    expect(taken).toEqual([true, false, true]);
  });

  it("takes every tap of a weekly one", () => {
    const store = storage();
    const weekly = { id: 7, schedule: {} };

    const taken = [weekly, weekly].map((tap) => isNewTap(tap, store));

    expect(taken).toEqual([true, true]);
  });
});

describe("readRang", () => {
  const now = DateTime.fromISO("2026-12-24T07:00", { zone: "utc" });

  it("reads what each kind of alarm carries", () => {
    const planned = [
      ...planEvents([event()], now),
      ...planTasks([task()], now),
      ...planNameAlone([notification({ days: [1] })], []),
    ];

    expect(planned.map((n) => readRang(n.extra))).toEqual([
      { kind: "event", id: "e", day: TODAY },
      { kind: "todo", id: "t" },
      { kind: "notification", id: "n" },
    ]);
  });

  it("reads none from an older alarm", () => {
    expect([readRang(undefined), readRang({})]).toEqual([null, null]);
  });
});

describe("readWidgetTap", () => {
  it("goes to the calendar's day, a section of Today, or Today", () => {
    const read = (tap: object) => readWidgetTap(tap, "2026-12-31");

    expect(read({ place: "calendar", day: "2027-01-01" })).toEqual({
      screen: "calendar",
      spot: { day: "2027-01-01", event: null },
    });
    expect(read({ place: "habits" })).toEqual({
      screen: "today",
      row: { section: "habits" },
    });
    expect(read({ place: "today" })).toEqual({ screen: "today", row: null });
    expect(read({ place: "new-todo" })).toEqual({
      screen: "today",
      row: { quickAdd: "todo" },
    });
    expect(read({ place: "diary" })).toEqual({
      screen: "today",
      row: { quickAdd: "diary" },
    });
    expect(read({ place: "voice" })).toEqual({
      screen: "today",
      row: { quickAdd: "voice" },
    });
    expect(read({ place: "record" })).toBeNull();
    expect(read({ place: "elsewhere" })).toBeNull();
  });
});
