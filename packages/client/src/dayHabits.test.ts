// Guards the week's count: a habit hidden or misreported shows no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Habit } from "./api";
import { dayHabits, habitCards, laterTimes } from "./dayHabits";
import type { JournalNotification } from "./notifications";

// A Thursday, its week Dec 20 to 26.
const TODAY = "2026-12-24";

const habit = (timesPerWeek: number, doneDates: string[]): Habit => ({
  id: "habit",
  text: "Read",
  minimum: null,
  times_per_week: timesPerWeek,
  active: true,
  done_dates: doneDates,
  weeks: [],
});

const rows = (h: Habit, date = TODAY) => dayHabits([h], date, TODAY);

describe("dayHabits", () => {
  it("keeps a habit while its week asks more, in reach or not", () => {
    expect(rows(habit(3, [TODAY]))).toHaveLength(1);
    expect(rows(habit(7, ["2026-12-22", "2026-12-23"]))).toHaveLength(1);
  });

  it("drops a met habit, unless ticked today", () => {
    expect(rows(habit(1, ["2026-12-22"]))).toEqual([]);
    expect(rows(habit(1, [TODAY]))).toHaveLength(1);
  });

  it("leaves an older week's day to what it asked or saw done", () => {
    expect(rows(habit(7, []), "2026-12-10")).toEqual([]);
  });

  it("shows every active habit on another day of this week", () => {
    const met = habit(1, ["2026-12-22"]);

    expect(rows(met, "2026-12-22")).toEqual([
      { habit: met, done: true, cantWait: false },
    ]);
  });
});

describe("today's habits that can't wait", () => {
  const cantWait = (h: Habit, today: string) =>
    dayHabits([h], today, today)[0]!.cantWait;

  // The fewest days a week that can't wait, nothing done.
  it.each([
    ["Sunday", "2026-12-20", 7],
    ["Monday", "2026-12-21", 6],
    ["Tuesday", "2026-12-22", 5],
    ["Wednesday", "2026-12-23", 4],
    ["Thursday", "2026-12-24", 3],
    ["Friday", "2026-12-25", 2],
    ["Saturday", "2026-12-26", 1],
  ])("on %s are those the days left can't spare", (_name, today, fewest) => {
    const targets = [1, 2, 3, 4, 5, 6, 7];

    const late = targets.filter((times) => cantWait(habit(times, []), today));

    expect(late).toEqual(targets.filter((times) => times >= fewest));
  });

  it("count the days already done", () => {
    const once = habit(2, ["2026-12-21"]);

    expect(cantWait(once, "2026-12-25")).toBe(false);
    expect(cantWait(once, "2026-12-26")).toBe(true);
  });

  it.each([
    ["one that can wait", 2, false],
    ["one that can't", 3, true],
  ])("keep %s where it is as today is ticked", (_case, times, expected) => {
    expect(cantWait(habit(times, []), TODAY)).toBe(expected);
    expect(cantWait(habit(times, [TODAY]), TODAY)).toBe(expected);
  });

  it("take one already out of reach", () => {
    expect(cantWait(habit(5, []), "2026-12-25")).toBe(true);
  });

  it("leave a met one ticked today, and a stopped one", () => {
    const met = habit(1, ["2026-12-22", TODAY]);
    const stopped = { ...habit(7, [TODAY]), active: false };

    expect(cantWait(met, TODAY)).toBe(false);
    expect(cantWait(stopped, TODAY)).toBe(false);
  });

  it("mark none on another day", () => {
    expect(rows(habit(7, []), "2026-12-23")[0]!.cantWait).toBe(false);
  });
});

describe("a stopped habit", () => {
  const stopped = (doneDates: string[], weeks: Habit["weeks"] = []): Habit => ({
    ...habit(7, doneDates),
    active: false,
    weeks,
  });

  it("shows today only when ticked today", () => {
    const asked = [{ start_date: "2026-12-20", times_per_week: 7 }];

    expect(rows(stopped([], asked))).toEqual([]);
    expect(rows(stopped([TODAY]))).toHaveLength(1);
  });

  it("shows another day when done on it or asked by its week", () => {
    const asked = [{ start_date: "2026-12-13", times_per_week: 7 }];

    expect(rows(stopped([], asked), "2026-12-18")).toHaveLength(1);
    expect(rows(stopped(["2026-12-10"]), "2026-12-10")).toHaveLength(1);
    expect(rows(stopped([], asked), "2026-12-10")).toEqual([]);
  });
});

describe("the card for later today", () => {
  // A Thursday, ISO weekday 4.
  const nine = DateTime.fromISO(`${TODAY}T09:00`);

  const notification = (
    time: string,
    fields: Partial<JournalNotification> = {},
  ): JournalNotification => ({
    id: time,
    number: 1,
    time,
    days: [4],
    notifies: true,
    name: "Pills",
    minutes: null,
    todos: false,
    habitIds: ["habit"],
    ...fields,
  });

  it("takes a habit by its first notification of the day, silent or not", () => {
    const silent = notification("21:00", { notifies: false });
    const times = (...list: JournalNotification[]) => [
      ...laterTimes(list, nine),
    ];

    expect(times(notification("22:00"), silent)).toEqual([["habit", "21:00"]]);
    expect(times(silent, notification("08:00"))).toEqual([]);
    expect(times(notification("09:00"))).toEqual([]);
    expect(times(notification("21:00", { days: [5] }))).toEqual([]);
  });

  const named = (id: string, cantWait: boolean, active = true) => ({
    habit: { ...habit(7, []), id, active },
    done: false,
    cantWait,
  });
  const shown = (cards: ReturnType<typeof habitCards>) =>
    cards.map((card) => [card.kind, card.rows.map((row) => row.habit.id)]);

  it("stands last, by time, holding those that can't wait too", () => {
    const rows = [
      named("night", true),
      named("read", true),
      named("walk", false),
      named("tea", false),
    ];
    const later = new Map([
      ["night", "22:00"],
      ["tea", "20:00"],
    ]);

    expect(shown(habitCards(rows, later))).toEqual([
      ["needed", ["read"]],
      ["can-wait", ["walk"]],
      ["later", ["tea", "night"]],
    ]);
  });

  it("draws no empty card, and leaves a stopped habit out of it", () => {
    const later = new Map([["old", "22:00"]]);
    const rows = [named("old", false, false)];

    expect(shown(habitCards(rows, later))).toEqual([["can-wait", ["old"]]]);
  });
});
