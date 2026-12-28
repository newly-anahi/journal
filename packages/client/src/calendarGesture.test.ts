// Guards the calendar's touches: a scroll taken for a swipe changes the day
// under the thumb, and a zoom about the wrong point loses the hour looked at.
import { describe, expect, it } from "vitest";

import {
  boxLines,
  directionOf,
  type Drag,
  dragTo,
  hoursAt,
  labelEvery,
  leastMinutes,
  scrollTopFor,
  slideLeft,
  startDrag,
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

// Columns 100 px wide, the 11th on the left, the 101st the last one there.
const follow = (start: Drag, points: [number, number][]) => {
  let drag = start;

  return points.map(([x, y]) => {
    const next = dragTo(drag, x, y, 100, 100);
    drag = next.drag;
    return [drag.way, next.column];
  });
};

// A full circle of radius 100 that starts out from 0, 0 at `degrees`.
const circleFrom = (degrees: number): [number, number][] => {
  const toPoint = (angle: number): [number, number] => {
    const radians = (angle * Math.PI) / 180;
    return [100 * Math.cos(radians), 100 * Math.sin(radians)];
  };
  const around = Array.from({ length: 37 }, (_, i) => degrees + i * 10);

  return around.map(toPoint);
};

describe("dragTo", () => {
  it.each([0, 180])("follows only x all round a circle from %i", (degrees) => {
    const circle = circleFrom(degrees);
    const followed = follow(startDrag(0, 0, 10), circle);

    expect(followed).toEqual(circle.map(([x]) => ["sideways", 10 - x / 100]));
  });

  it.each([90, 270])("never moves the columns from %i", (degrees) => {
    const followed = follow(startDrag(0, 0, 10), circleFrom(degrees));

    expect(followed).toEqual(Array(37).fill(["vertical", null]));
  });

  it("is undecided until the finger has moved", () => {
    expect(follow(startDrag(0, 0, 10), [[4, 0]])).toEqual([[null, null]]);
  });

  it("crosses as many days as the finger does", () => {
    expect(follow(startDrag(0, 0, 10), [[-350, 0]])).toEqual([
      ["sideways", 13.5],
    ]);
  });

  it("stops at an end, and comes back from there", () => {
    const points: [number, number][] = [
      [200, 0],
      [150, 0],
    ];

    expect(follow(startDrag(0, 0, 1), points)).toEqual([
      ["sideways", 0],
      ["sideways", 0.5],
    ]);
  });
});

describe("slideLeft", () => {
  it("is all at the start and nothing after 300 ms", () => {
    expect([0, 150, 300, 900].map(slideLeft)).toEqual([1, 0.25, 0, 0]);
  });
});

describe("boxLines", () => {
  it("counts whole lines, one at least", () => {
    const heights = [20, 33, 34, 48, 64];

    expect(heights.map(boxLines)).toEqual([1, 1, 2, 2, 4]);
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
