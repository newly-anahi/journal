// Guards a file handed to someone else: a part left out, or a diary heading that
// swallows the parts after it, shows no error.
import { describe, expect, it } from "vitest";

import type { Habit, Task } from "./api";
import {
  buildExport,
  exportRangeOf,
  type ExportData,
  type ExportRange,
} from "./export";

const week: ExportRange = { kind: "week", start: "2026-12-20" };

const data = (fields: Partial<ExportData>): ExportData => ({
  pages: [],
  moods: [],
  tasks: [],
  bucket: [],
  habits: [],
  weekNotes: [],
  notes: [],
  notifications: [],
  events: [],
  today: "2027-01-10",
  ...fields,
});

const page = (
  date: string,
  fields: Partial<ExportData["pages"][number]> = {},
) => ({
  entry_date: date,
  name: "",
  body: null,
  responses: [],
  recordings: [],
  photos: 0,
  ...fields,
});

const voiceNote = (answerId: string | null, transcript: string | null) => ({
  prompt_response_id: answerId,
  duration_ms: 125_000,
  transcript,
  created_at: "2026-12-23T10:00:00.000Z",
});

const task = (text: string, doneDate: string): Task => ({
  id: text,
  text,
  done_date: doneDate,
  planned_date: null,
  description: null,
  location: null,
  checklist: [],
  repeat: null,
  timing: null,
  number: 1,
  created_at: "2026-12-21T10:00:00.000Z",
});

const run: Habit = {
  id: "run",
  text: "Run",
  minimum: null,
  times_per_week: 3,
  active: true,
  done_dates: ["2026-12-21", "2026-12-23"],
  weeks: [{ start_date: "2026-12-20", times_per_week: 3 }],
};

describe("buildExport", () => {
  it("goes day by day, leaving out days with nothing", () => {
    const markdown = buildExport(
      data({
        tasks: [task("Post", "2026-12-25"), task("Call", "2026-12-22")],
        moods: [{ mood_date: "2026-12-22", level: 4 }],
        habits: [run],
        weekNotes: [{ week_start: "2026-12-20", text: "Sleep" }],
      }),
      week,
    );

    expect(markdown).toBe(
      [
        "# Week of 20 to 26 December 2026",
        "## Tuesday 22 December 2026",
        "Mood: Good",
        "### Todos done",
        "- Call",
        "## Friday 25 December 2026",
        "### Todos done",
        "- Post",
        "## Habits",
        "- Run: Mon, Wed (2 of 3 days)",
        "## What to change next week",
        "Sleep",
      ].join("\n\n") + "\n",
    );
  });

  it("keeps a voice note with no text, under its question", () => {
    const markdown = buildExport(
      data({
        pages: [
          page("2026-12-23", {
            name: "December 23, 2026",
            responses: [
              { id: "a", prompt_text: "Good?", response: null },
              { id: "b", prompt_text: "Bad?", response: " " },
            ],
            recordings: [voiceNote("a", null)],
          }),
        ],
      }),
      { kind: "day", date: "2026-12-23" },
    );

    expect(markdown).toBe(
      [
        "# Wednesday 23 December 2026",
        "## Questions",
        "**Good?**",
        "Voice note, 2 min, not written out",
      ].join("\n\n") + "\n",
    );
  });

  it("says how many photos a day has that the file lacks", () => {
    const pages = [
      page("2026-12-22", { name: "December 22, 2026", photos: 1 }),
      page("2026-12-23", { name: "December 23, 2026", photos: 2 }),
    ];

    expect(buildExport(data({ pages }), week)).toBe(
      [
        "# Week of 20 to 26 December 2026",
        "## Tuesday 22 December 2026",
        "1 photo, not in this file",
        "## Wednesday 23 December 2026",
        "2 photos, not in this file",
      ].join("\n\n") + "\n",
    );
  });

  it("lists the notifications in the export of everything", () => {
    const morning = {
      id: "a",
      number: 1,
      time: "08:00",
      days: [1, 2],
      notifies: false,
      name: "Morning",
      minutes: 150,
      todos: true,
      habitIds: ["run", "gone"],
    };
    const markdown = buildExport(
      data({ habits: [run], notifications: [morning] }),
      { kind: "all" },
    );

    expect(markdown).toContain(
      "# Notifications\n\n- Morning: 8:00 AM, 2 h 30 min, Mon, Tue, Today's todos, Run, doesn't notify\n",
    );
  });

  it("lists the events after the notifications", () => {
    const event = (fields: Partial<ExportData["events"][number]>) => ({
      id: "e",
      number: 1,
      name: "Call",
      description: null,
      location: null,
      start_date: "2026-12-24",
      time: "09:00",
      minutes: 90,
      notify_minutes: 0,
      end_date: null,
      repeat: null,
      until_date: null,
      skipped_dates: [],
      ...fields,
    });
    const allDay = { time: null, minutes: null, notify_minutes: null };
    const events = [
      event({ notify_minutes: null }),
      event({ ...allDay, name: "Trip", end_date: "2026-12-26" }),
      event({
        name: "Run",
        repeat: { every: 1, unit: "week", days: [1, 4] },
        until_date: "2027-01-02",
        time: "23:00",
      }),
      event({
        name: "Bins",
        repeat: { every: 2, unit: "week", days: [4] },
        skipped_dates: ["2027-01-07"],
      }),
      event({
        name: "Rent",
        repeat: { every: 1, unit: "month", days: null },
      }),
    ];
    const morning = {
      id: "n",
      number: 1,
      time: "08:00",
      days: [1],
      notifies: true,
      name: "Morning",
      minutes: null,
      todos: false,
      habitIds: [],
    };
    const everything = data({ events, notifications: [morning] });
    const lines = [
      "- Call: Thursday 24 December 2026, 9:00 \u2013 10:30 AM, doesn't notify",
      "- Trip: Thursday 24 December 2026 \u2013 Saturday 26 December 2026, all day",
      "- Run: Mon, Thu from Thursday 24 December 2026 until Saturday 2 January 2027, 11:00 PM \u2013 12:30 AM",
      "- Bins: Every 2 weeks (Thu) from Thursday 24 December 2026 except Thursday 7 January 2027, 9:00 \u2013 10:30 AM",
      "- Rent: Every month from Thursday 24 December 2026, 9:00 \u2013 10:30 AM",
    ];

    expect(buildExport(everything, { kind: "all" })).toContain(
      `- Morning: 8:00 AM, Mon\n\n# Events\n\n${lines.join("\n")}\n`,
    );
    expect(buildExport(everything, week)).toBeNull();
  });

  it("lists an event's location and description under it", () => {
    const call = {
      id: "e",
      number: 1,
      name: "Call",
      description: "Ask about\n# the card",
      location: "Main St 4",
      start_date: "2026-12-24",
      end_date: null,
      time: null,
      minutes: null,
      notify_minutes: null,
      repeat: null,
      until_date: null,
      skipped_dates: [],
    };

    expect(buildExport(data({ events: [call] }), { kind: "all" })).toContain(
      "all day\n  - Location: Main St 4\n  - Description: Ask about\n    ### the card\n",
    );
  });

  it("puts a todo's time beside it", () => {
    const timing = { time: "15:00", minutes: 30, notify_minutes: 0 };
    const tasks = [{ ...task("Dentist", "2026-12-24"), timing }];

    const file = buildExport(data({ tasks }), {
      kind: "day",
      date: "2026-12-24",
    });

    expect(file).toContain("- Dentist, 3:00 \u2013 3:30 PM\n");
  });

  it("holds the notes in the export of everything only", () => {
    const notes = [
      {
        id: "a",
        text: "Films\nAlien",
        updated_at: "2026-12-22T10:00:00.000Z",
        recordings: [],
      },
      {
        id: "b",
        text: "\n\nLandlord\n# Heat",
        updated_at: "2026-12-23T10:00:00.000Z",
        recordings: [],
      },
    ];
    const morning = {
      id: "n",
      number: 1,
      time: "08:00",
      days: [1],
      notifies: true,
      name: "Morning",
      minutes: null,
      todos: false,
      habitIds: [],
    };
    const tasks = [task("Call", "2026-12-23")];
    const everything = data({ notes, tasks, notifications: [morning] });

    expect(buildExport(everything, { kind: "all" })).toContain(
      "- Call\n\n# Notes\n\n## Landlord\n\n### Heat\n\n## Films\n\nAlien\n\n# Notifications",
    );
    expect(buildExport(everything, week)).not.toContain("Films");
    expect(
      buildExport(everything, { kind: "day", date: "2026-12-23" }),
    ).not.toContain("Films");
  });

  it("writes a note's voice notes under it, one of voice alone too", () => {
    const clip = {
      prompt_response_id: null,
      duration_ms: 5000,
      transcript: null,
      created_at: "2026-12-22T10:00:00.000Z",
    };
    const updated_at = "2026-12-22T10:00:00.000Z";
    const said = { ...clip, transcript: "Heat too" };
    const notes = [
      { id: "a", text: "Films\nAlien", updated_at, recordings: [said] },
      { id: "b", text: "", updated_at, recordings: [clip] },
    ];

    expect(buildExport(data({ notes }), { kind: "all" })).toContain(
      "## Films\n\nAlien\n\nVoice note: Heat too\n\n## Voice note\n\nVoice note, 5 sec, not written out",
    );
  });

  it("gives no bracket to a habit with no number that week", () => {
    const habits = [{ ...run, weeks: [] }];

    expect(buildExport(data({ habits }), week)).toContain("- Run: Mon, Wed\n");
  });

  it("holds an answer without a diary", () => {
    const responses = [{ id: "a", prompt_text: "Good?", response: "Tea" }];
    const markdown = buildExport(
      data({ pages: [page("2026-12-23", { responses })] }),
      week,
    );

    expect(markdown).toContain("### Questions\n\n**Good?**\n\nTea");
    expect(markdown).not.toContain("Diary");
  });

  it("is nothing for an empty range, habits asked or not", () => {
    const habits = [{ ...run, done_dates: [] }];

    expect(buildExport(data({ habits }), week)).toBeNull();
    expect(
      buildExport(data({}), { kind: "day", date: "2026-12-23" }),
    ).toBeNull();
  });

  it("holds a day with only a bucket list item ticked", () => {
    const item = {
      id: "swim",
      text: "Swim",
      description: null,
      location: null,
      completions: [{ id: "c", done_date: "2026-12-23" }],
    };
    const markdown = buildExport(data({ bucket: [item] }), {
      kind: "day",
      date: "2026-12-23",
    });

    expect(markdown).toContain("## Bucket list\n\n- Swim\n");
  });

  it("holds every page with something on it, oldest first", () => {
    const pages = [
      page("2026-12-23", { name: "December 23, 2026", body: "Later" }),
      page("2026-12-21", { name: "December 21, 2026" }),
      page("2026-01-02", { name: "Snow", body: "First" }),
    ];

    expect(buildExport(data({ pages }), { kind: "all" })).toBe(
      [
        "# Friday 2 January 2026",
        "Page name: Snow",
        "## Diary",
        "First",
        "# Wednesday 23 December 2026",
        "## Diary",
        "Later",
      ].join("\n\n") + "\n",
    );
  });

  it("holds in all days what each day's file does, and each week's note", () => {
    const markdown = buildExport(
      data({
        habits: [run],
        weekNotes: [{ week_start: "2026-12-20", text: "Sleep" }],
      }),
      { kind: "all" },
    );

    expect(markdown).toBe(
      [
        "# Monday 21 December 2026",
        "## Habits",
        "- Run",
        "# Wednesday 23 December 2026",
        "## Habits",
        "- Run",
        "# Week of 20 to 26 December 2026",
        "## What to change next week",
        "Sleep",
      ].join("\n\n") + "\n",
    );
  });

  it("keeps the diary's headings under its own", () => {
    const body = "# Top\nWords\n---\n```\n# code";
    const markdown = buildExport(
      data({ pages: [page("2026-12-23", { body })] }),
      { kind: "day", date: "2026-12-23" },
    );

    expect(markdown).toContain("### Top\nWords\n\n---\n```\n# code\n```\n");
  });

  it("spells out a week over two months or years", () => {
    const tasks = [task("Call", "2026-12-30")];
    const markdown = buildExport(data({ tasks }), {
      kind: "week",
      start: "2026-12-27",
    });

    expect(markdown).toContain(
      "# Week of 27 December 2026 to 2 January 2027\n",
    );
  });
});

describe("exportRangeOf", () => {
  it("names a week by any day of it", () => {
    const week = { kind: "week", start: "2026-12-27" };

    expect(exportRangeOf("week", "2026-12-27")).toEqual(week);
    expect(exportRangeOf("week", "2027-01-02")).toEqual(week);
  });

  it("gives the day itself, and everything whatever the date", () => {
    expect(exportRangeOf("day", "2026-12-23")).toEqual({
      kind: "day",
      date: "2026-12-23",
    });
    expect(exportRangeOf("all", "")).toEqual({ kind: "all" });
  });

  it("gives nothing for an empty or impossible date", () => {
    for (const date of ["", "2026-02-30", "20266-01-01"]) {
      expect(exportRangeOf("day", date)).toBeNull();
      expect(exportRangeOf("week", date)).toBeNull();
    }
  });
});
