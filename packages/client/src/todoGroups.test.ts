// Guards that no open todo falls between the groups.
import { describe, expect, it } from "vitest";

import type { Task } from "./api";
import { todoGroups } from "./todoGroups";

const task = (
  id: string,
  plannedDate: string | null,
  doneDate: string | null = null,
): Task => {
  const created_at = "2026-12-01T10:00:00.000Z";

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

const ids = (tasks: Task[]) => tasks.map((t) => t.id);

describe("todoGroups", () => {
  it("groups by planned day, a todo done today included", () => {
    const groups = todoGroups(
      [
        task("long ago", "2026-11-01"),
        task("yesterday", "2026-12-23"),
        task("today", "2026-12-24"),
        task("january", "2027-01-02"),
        task("tomorrow", "2026-12-25"),
        task("no date", null),
        task("ticked", "2026-12-23", "2026-12-24"),
        task("done before", "2026-12-24", "2026-12-23"),
      ],
      "2026-12-24",
    );

    expect(ids(groups.earlier)).toEqual(["ticked", "yesterday", "long ago"]);
    expect(ids(groups.today)).toEqual(["today"]);
    expect(ids(groups.comingUp)).toEqual(["tomorrow", "january"]);
    expect(ids(groups.noDate)).toEqual(["no date"]);
  });
});
