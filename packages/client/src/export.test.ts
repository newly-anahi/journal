// Guards a file handed to someone else: a part left out, or a diary heading that
// swallows the parts after it, shows no error.
import { describe, expect, it } from "vitest";

import type { Habit, Task } from "./api";
import { buildExport, type ExportData, type ExportRange } from "./export";

const week: ExportRange = { kind: "week", start: "2026-12-21" };

const data = (fields: Partial<ExportData>): ExportData => ({
  pages: [],
  moods: [],
  tasks: [],
  habits: [],
  notes: [],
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
  created_at: "2026-12-21T10:00:00.000Z",
});

const run: Habit = {
  id: "run",
  text: "Run",
  minimum: null,
  times_per_week: 3,
  active: true,
  done_dates: ["2026-12-21", "2026-12-23"],
  weeks: [{ start_date: "2026-12-21", times_per_week: 3 }],
};

describe("buildExport", () => {
  it("goes day by day, leaving out days with nothing", () => {
    const markdown = buildExport(
      data({
        tasks: [task("Post", "2026-12-25"), task("Call", "2026-12-22")],
        moods: [{ mood_date: "2026-12-22", level: 4 }],
        habits: [run],
        notes: [{ week_start: "2026-12-21", text: "Sleep" }],
      }),
      week,
    );

    expect(markdown).toBe(
      [
        "# Week of 21 to 27 December 2026",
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
      start: "2026-12-28",
    });

    expect(markdown).toContain(
      "# Week of 28 December 2026 to 3 January 2027\n",
    );
  });
});
