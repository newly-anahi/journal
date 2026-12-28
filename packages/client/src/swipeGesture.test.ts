// Guards which way a finger goes: a scroll taken for a swipe changes the screen
// under the thumb.
import { describe, expect, it } from "vitest";

import { directionOf, speedAt } from "./swipeGesture";

const at = (degrees: number) => {
  const radians = (degrees * Math.PI) / 180;
  return directionOf(100 * Math.cos(radians), 100 * Math.sin(radians));
};

describe("directionOf", () => {
  it("is sideways within 30 degrees of level, either way", () => {
    expect([0, 29, -29, 151, 209].map(at)).toEqual(Array(5).fill("sideways"));
  });

  it("is up or down for all else, the diagonal included", () => {
    expect([31, 45, 90, -60, 135].map(at)).toEqual(Array(5).fill("vertical"));
  });

  it("waits for a finger to move", () => {
    expect(directionOf(4, 0)).toBeNull();
  });
});

describe("speedAt", () => {
  // A finger going left 1 px a ms, seen every 20 ms.
  const moving = Array.from({ length: 11 }, (_, i) => ({
    x: -20 * i,
    time: 20 * i,
  }));

  it("is over the last 100 ms, not the whole swipe", () => {
    const slowThenFast = [
      { x: 0, time: 0 },
      { x: -10, time: 500 },
      { x: -20, time: 1000 },
    ];

    expect(speedAt(slowThenFast, -80, 1100)).toBeCloseTo(-0.6);
    expect(speedAt(moving, -220, 220)).toBeCloseTo(-1);
  });

  it("is nothing for a finger that stopped before lifting", () => {
    expect(speedAt(moving, -200, 400)).toBe(0);
  });

  it("takes a swipe shorter than 100 ms whole", () => {
    expect(speedAt([{ x: 0, time: 0 }], 30, 50)).toBeCloseTo(0.6);
  });
});
