// Guards what a day lists: a todo left off or listed twice shows no error.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { Task } from "./api";
import { dayTodos } from "./dayTodos";
import { planListed } from "./notificationPlan";

const TODAY = "2026-12-24";

const task = (
  id: string,
  plannedDate: string | null,
  doneDate: string | null = null,
  created = "01",
): Task => {
  const created_at = `2026-12-${created}T10:00:00.000Z`;

  return {
    id,
    text: id,
    done_date: doneDate,
    planned_date: plannedDate,
    description: null,
    location: null,
    checklist: [],
    repeat: null,
    timing: null,
    number: 1,
    created_at,
  };
};

const ids = (tasks: Task[], date = TODAY) =>
  dayTodos(tasks, date, TODAY).map((row) => row.task.id);

describe("dayTodos for a day to come", () => {
  it("lists what's planned there, open or ticked today, and no other", () => {
    const day = "2026-12-28";
    const tasks = [
      task("ticked today", day, TODAY, "02"),
      task("open", day, null, "01"),
      task("done earlier", day, "2026-12-23"),
      task("planned before", TODAY),
      task("planned after", "2026-12-29"),
      task("no date", null),
    ];

    expect(ids(tasks, day)).toEqual(["open", "ticked today"]);
  });
});

describe("dayTodos", () => {
  it("fills what today's own leave of five, in order", () => {
    const tasks = [
      task("old no date", null, null, "01"),
      task("new no date", null, null, "02"),
      task("next week", "2026-12-30"),
      task("tomorrow", "2026-12-25"),
      task("monday", "2026-12-21"),
      task("yesterday", "2026-12-23"),
      task("stale", "2026-12-17"),
      task("own", TODAY),
    ];

    expect(ids(tasks)).toEqual([
      "own",
      "yesterday",
      "monday",
      "tomorrow",
      "next week",
    ]);
  });

  it("lists a todo over six days late here, never in a notification", () => {
    const tasks = [task("stale", "2026-12-17")];
    const morning = DateTime.fromISO(`${TODAY}T07:00`, { zone: "utc" });
    const list = [
      {
        id: "a",
        number: 1,
        time: "08:00",
        days: [1, 2, 3, 4, 5, 6, 7],
        notifies: true,
        name: "Morning",
        minutes: null,
        todos: true,
        habitIds: [],
      },
    ];

    expect(ids(tasks)).toEqual(["stale"]);
    const bodies = planListed(list, tasks, [], morning).map((n) => n.body);

    expect(new Set(bodies)).toEqual(new Set([""]));
  });

  it("shows all of today's own past five, and no others", () => {
    const own = ["a", "b", "c", "d", "e", "f"].map((id) => task(id, TODAY));

    expect(ids([...own, task("other", null)])).toHaveLength(6);
  });

  it("keeps a ticked one in place, and last when there's no room", () => {
    const tasks = [
      task("ticked", "2026-12-23", TODAY),
      ...["a", "b", "c", "d"].map((id) => task(id, TODAY)),
      task("open", "2026-12-22"),
      task("ticked later", null, TODAY),
    ];

    expect(ids(tasks)).toEqual(["a", "b", "c", "d", "ticked", "ticked later"]);
  });

  const newer = ["02", "03", "04", "05"].map((day) =>
    task(day, null, null, day),
  );
  const shownKeeping = (tasks: Task[], places: string[]) =>
    dayTodos(tasks, TODAY, TODAY, new Set(places)).map((row) => row.task.id);

  it("keeps a kept place as newer ones fill the room, in its order", () => {
    const tasks = [
      task("own", TODAY),
      task("kept", null, null, "01"),
      ...newer,
    ];
    const shown = (places: string[]) => shownKeeping(tasks, places);

    expect(shown([])).toEqual(["own", "05", "04", "03", "02"]);
    expect(shown(["kept"])).toEqual(["own", "05", "04", "03", "kept"]);
    expect(shown(["04"])).toEqual(["own", "05", "04", "03", "02"]);
  });

  it("holds a kept one ticked today in its place, not last", () => {
    const tasks = [
      task("own", TODAY),
      task("kept", null, TODAY, "01"),
      ...newer,
      task("06", null, null, "06"),
    ];

    expect(shownKeeping(tasks, [])).toEqual([
      "own",
      "06",
      "05",
      "04",
      "03",
      "kept",
    ]);
    expect(shownKeeping(tasks, ["kept"])).toEqual([
      "own",
      "06",
      "05",
      "04",
      "kept",
    ]);
  });

  it("goes past five only for more kept or planned than that", () => {
    const names = ["a", "b", "c", "d", "e", "f"];
    const tasks = [task("own", TODAY), ...names.map((id) => task(id, null))];
    const shown = dayTodos(tasks, TODAY, TODAY, new Set(names));

    expect(shown).toHaveLength(7);
  });

  it("fills with a repeating one only from its day", () => {
    const daily = { every: 1, unit: "day" as const, on: null };
    const tasks = [
      { ...task("tomorrow's", "2026-12-25"), repeat: daily },
      { ...task("yesterday's", "2026-12-23"), repeat: daily },
      { ...task("own", TODAY), repeat: daily },
    ];

    expect(ids(tasks)).toEqual(["own", "yesterday's"]);
  });

  it("shows on another day what was done then or is still open for it", () => {
    const tasks = [
      task("done then", null, "2026-12-20"),
      task("open for it", "2026-12-20"),
      task("done since", "2026-12-20", "2026-12-22"),
    ];

    expect(ids(tasks, "2026-12-20")).toEqual(["done then", "open for it"]);
  });

  it("notes where a todo comes from", () => {
    const tasks = [
      task("own", TODAY),
      task("monday", "2026-12-21"),
      task("saturday", "2026-12-26"),
    ];

    const notes = dayTodos(tasks, TODAY, TODAY).map((row) => row.note);

    expect(notes).toEqual([undefined, "from Mon", "Sat 26"]);
  });
});

describe("dayTodos on a past day", () => {
  // Gone from the day, it could only be ticked again as done today.
  it("keeps an unticked todo it was showing", () => {
    const unticked: Task = {
      id: "post",
      text: "Post",
      done_date: null,
      planned_date: null,
      description: null,
      location: null,
      checklist: [],
      repeat: null,
      timing: null,
      number: 1,
      created_at: "2026-12-01T10:00:00.000Z",
    };
    const shown = (kept: string[]) =>
      dayTodos([unticked], "2026-12-20", "2026-12-24", new Set(kept)).map(
        (row) => row.task.id,
      );

    expect(shown([])).toEqual([]);
    expect(shown(["post"])).toEqual(["post"]);
  });
});

describe("a todo's time on its row", () => {
  const timing = { time: "15:00", minutes: 30, notify_minutes: 0 };
  const note = (plannedDate: string, date = TODAY) =>
    dayTodos([{ ...task("t", plannedDate), timing }], date, TODAY)[0]?.note;

  it("is said for its day and one ahead, not once carried over", () => {
    expect(note(TODAY)).toBe("3:00 PM");
    expect(note("2026-12-25")).toBe("Tomorrow, 3:00 PM");
    expect(note("2026-12-22")).toBe("from Tue");
  });
});
