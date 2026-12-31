// Guards what the home screen shows: nothing done, held ones marked, and no
// text past names.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Habit, JournalEvent, Task } from "./api";
import type { JournalNotification } from "./notifications";
import { widgetCopy, type WidgetLists } from "./widgetCopy";

const NOW = DateTime.fromISO("2026-12-31T12:00");

const task = (id: string, changes: Partial<Task> = {}): Task => ({
  id,
  text: id,
  description: "secret",
  location: "secret",
  checklist: [],
  planned_date: "2026-12-31",
  done_date: null,
  repeat: null,
  timing: null,
  number: 1,
  created_at: `2026-12-01T00:00:0${id.length}.000Z`,
  ...changes,
});

const habit = (id: string, done_dates: string[] = []): Habit => ({
  id,
  text: id,
  minimum: null,
  times_per_week: 7,
  active: true,
  done_dates,
  weeks: [],
});

const lists = (changes: Partial<WidgetLists>): WidgetLists => ({
  tasks: [],
  habits: [],
  events: [],
  notifications: [],
  ...changes,
});

describe("widgetCopy", () => {
  it("has the open todos and habits, the held ones marked", () => {
    const timing = { time: "16:00", minutes: 30, notify_minutes: 0 };
    const copy = widgetCopy(
      lists({
        tasks: [
          task("bank", { timing }),
          task("done", { done_date: "2026-12-31" }),
          task("tomorrow", { planned_date: "2027-01-01", timing }),
        ],
        habits: [habit("read"), habit("walked", ["2026-12-31"])],
      }),
      ["read"],
      NOW,
    );

    const today = copy.days.at(0)!;
    expect(today.day).toBe("2026-12-31");
    expect(today.todos).toEqual([
      { name: "bank", time: "4:00 PM", held: false },
      { name: "tomorrow", time: undefined, held: false },
    ]);
    expect(today.habits).toEqual([
      { name: "read", time: undefined, held: true },
    ]);
  });

  it("has each day's todos and habits, held and later as of that day", () => {
    const night: JournalNotification = {
      id: "n",
      number: 1,
      name: "Night",
      time: "09:00",
      days: [1, 2, 3, 4, 5, 6, 7],
      todos: false,
      habitIds: ["read"],
      notifies: true,
      minutes: 15,
    };
    const timing = { time: "16:00", minutes: 30, notify_minutes: 0 };
    const copy = widgetCopy(
      lists({
        tasks: [task("tomorrow", { planned_date: "2027-01-01", timing })],
        habits: [habit("read", ["2026-12-31"])],
        notifications: [night],
      }),
      ["read", "tomorrow"],
      NOW,
    );

    expect(copy.days).toHaveLength(14);
    // Noon is past nine today, and tomorrow has not begun.
    expect(copy.days.at(1)).toMatchObject({
      day: "2027-01-01",
      todos: [{ name: "tomorrow", time: "4:00 PM", held: false }],
      habits: [{ name: "read", time: "9:00 AM", held: false }],
    });
  });

  it("has the journal's own for 14 days, a done todo left out", () => {
    const daily: JournalEvent = {
      id: "e",
      number: 1,
      notify_minutes: null,
      name: "Standup",
      description: "secret",
      location: "secret",
      start_date: "2026-12-30",
      end_date: "2026-12-30",
      repeat: { unit: "day", every: 1, days: null },
      until_date: null,
      skipped_dates: [],
      time: "09:00",
      minutes: 15,
    };
    const timing = { time: "10:00", minutes: 30, notify_minutes: 0 };
    const copy = widgetCopy(
      lists({
        events: [daily],
        tasks: [task("done", { done_date: "2026-12-31", timing })],
      }),
      [],
      NOW,
    );

    expect(copy.days.flatMap((day) => day.events)).toHaveLength(14);
    expect(copy.days.at(0)?.events).toEqual([
      { name: "Standup", start: 540, end: 555 },
    ]);
    expect(copy.days.at(-1)?.day).toBe("2027-01-13");
    expect(JSON.stringify(copy)).not.toContain("secret");
  });
});
