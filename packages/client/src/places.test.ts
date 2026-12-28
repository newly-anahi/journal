// Guards where a screen opens: a stale place hides the top of a page.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetMemory } from "./memory";
import { keepPlace, placeOf, startOver, tabTaps, takePlace } from "./places";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 24, 23, 50));
  forgetMemory();
});
afterEach(() => vi.useRealTimers());

describe("places", () => {
  it("opens where a screen was left, else at the top", () => {
    keepPlace("list:habits", 300);

    expect([placeOf("list:habits"), placeOf("list:bucket")]).toEqual([300, 0]);
  });

  it("gives a taken one once", () => {
    keepPlace("entry", 300);

    expect([takePlace("entry"), takePlace("entry")]).toEqual([300, 0]);
  });

  it("forgets them all on a new date, keeping what's left after it", () => {
    keepPlace("day:2026-12-24", 300);
    keepPlace("list:habits", 200);
    vi.advanceTimersByTime(20 * 60_000);
    keepPlace("list:habits", 100);

    expect([placeOf("day:2026-12-24"), placeOf("list:habits")]).toEqual([
      0, 100,
    ]);
  });

  it("forgets them on a tab's tap, which it counts", () => {
    keepPlace("list:habits", 300);
    const taps = tabTaps.value;
    startOver();

    expect([placeOf("list:habits"), tabTaps.value - taps]).toEqual([0, 1]);
  });

  it("forgets them on Lock", () => {
    keepPlace("list:habits", 300);
    forgetMemory();

    expect(placeOf("list:habits")).toBe(0);
  });
});
