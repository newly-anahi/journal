// Guards the calendar's touches: a scroll taken for a swipe changes the day
// under the thumb, and a zoom about the wrong point loses the hour looked at.
import { describe, expect, it } from "vitest";

import {
  directionOf,
  hoursAt,
  labelEvery,
  leastMinutes,
  type Pull,
  pullTo,
  runLeft,
  scrollTopFor,
  startPull,
  zoomedHour,
} from "./calendarGesture";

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

// A grid 400 px wide: a day takes a pull of 100.
const follow = (start: Pull, fingers: number[]) => {
  let pull = start;

  return fingers.map((finger) => {
    const next = pullTo(pull, finger, 400);
    pull = next.pull;
    return [pull.day, Number(next.offset.toFixed(3))];
  });
};

describe("pullTo", () => {
  const start = startPull(10, 400, 3, 100);

  it("springs, tight then looser, and snaps a day at a whole pull", () => {
    expect(follow(start, [350, 301, 300, 250, 200])).toEqual([
      [10, 0.087],
      [10, 0.343],
      [11, 0],
      [11, 0.087],
      [12, 0],
    ]);
  });

  it("counts every day of a finger that jumped", () => {
    expect(follow(start, [50])).toEqual([[13, 0.087]]);
  });

  it("goes back a day at a whole pull back, not at the edge", () => {
    expect(follow(start, [100, 101, 99, 150, 200, 300, 500])).toEqual([
      [13, 0],
      [13, -0],
      [13, 0],
      [13, -0.087],
      [12, 0],
      [11, 0],
      [9, 0],
    ]);
  });

  it("moves one day at most with a lone column", () => {
    const alone = startPull(10, 400, 1, 100);

    expect(follow(alone, [300, 50, 150, 250])).toEqual([
      [11, 0],
      [11, 0],
      [10, 0],
      [9, 0],
    ]);
  });

  it("stays at the calendar's ends", () => {
    expect(follow(startPull(0, 0, 3, 100), [50, 500])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });
});

describe("runLeft", () => {
  it("is all at the start and nothing after 120 ms", () => {
    expect([0, 60, 120, 500].map(runLeft)).toEqual([1, 0.25, 0, 0]);
  });
});

describe("zoom", () => {
  it("goes from a whole day on the screen to twice the usual", () => {
    expect([
      zoomedHour(64, 100, 150, 20),
      zoomedHour(64, 100, 500, 20),
      zoomedHour(64, 100, 10, 20),
    ]).toEqual([96, 128, 20]);
  });

  it("keeps the time between the fingers where it is", () => {
    const hours = hoursAt(600, 40, 64);

    expect(scrollTopFor(hours, 40, 128)).toBe(1240);
    expect(hoursAt(1240, 40, 128)).toBe(hours);
  });

  it("grows the smallest box's minutes as hours shrink", () => {
    expect([128, 64, 32, 16].map(leastMinutes)).toEqual([22.5, 45, 45, 75]);
  });

  it("leaves labels out of hours too short for them", () => {
    expect([64, 20, 19, 8].map(labelEvery)).toEqual([1, 1, 2, 3]);
  });
});
