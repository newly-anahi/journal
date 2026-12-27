import { describe, expect, it } from "vitest";

import type { BucketListItem } from "./api";
import { dayBucketItems } from "./bucketDay";

const DAY = "2026-12-27";

const item = (id: string, ...doneDates: string[]): BucketListItem => ({
  id,
  text: id,
  description: null,
  location: null,
  completions: doneDates.map((done_date, index) => ({
    id: `${id}-${index}`,
    done_date,
  })),
});

const shown = (
  items: BucketListItem[],
  ticking: string[] = [],
  kept: string[] = [],
) => {
  const isTicking = (id: string) => ticking.includes(id);
  const rows = dayBucketItems(items, DAY, isTicking, new Set(kept));

  return rows.map((row) => row.id);
};

describe("dayBucketItems", () => {
  const items = [item("today", DAY), item("before", "2026-12-20"), item("new")];

  it("shows only what was ticked on the day", () => {
    expect(shown(items)).toEqual(["today"]);
    expect(shown([item("before", "2026-12-20")])).toEqual([]);
  });

  it("shows a tick still on its way", () => {
    expect(shown(items, ["new"])).toEqual(["today", "new"]);
  });

  it("keeps a row shown before, unticked since", () => {
    expect(shown(items, [], ["before"])).toEqual(["today", "before"]);
  });
});
