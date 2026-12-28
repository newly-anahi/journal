// Guards the days a drag picks: a wrong one is saved, and rings or shows.
import { draggedDays } from "@journal/ui-common/draggedDays";
import { describe, expect, it } from "vitest";

// Sunday first, as the picker shows them.
const ROW = [7, 1, 2, 3, 4, 5, 6];

// The days at each place a finger landed on `first` passes through.
const drag = (before: number[], first: number, places: number[]) =>
  places.map((over) => draggedDays(before, ROW, first, over));

describe("draggedDays", () => {
  it("puts days back when a drag that takes them off comes back", () => {
    const before = [1, 2, 3, 4];

    expect(drag(before, 1, [3, 2, 1])).toEqual([[4], [3, 4], [2, 3, 4]]);
  });

  it("takes days away when a drag that adds them comes back", () => {
    expect(drag([5], 1, [3, 2, 1])).toEqual([
      [1, 2, 3, 5],
      [1, 2, 5],
      [1, 5],
    ]);
  });

  it("works the same past the first day to its other side", () => {
    expect(drag([], 2, [3, 2, 0])).toEqual([[2, 3], [2], [1, 2, 7]]);
  });

  it("misses none when a finger skips days", () => {
    expect(draggedDays([], ROW, 0, 6)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
