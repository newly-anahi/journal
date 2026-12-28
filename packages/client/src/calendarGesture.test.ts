// Guards the calendar's touches: a scroll taken for a swipe changes the day
// under the thumb, and a zoom about the wrong point loses the hour looked at.
import { describe, expect, it } from "vitest";

import {
  boxText,
  directionOf,
  type Drag,
  dragTo,
  hoursAt,
  isDrawn,
  labelEvery,
  type LetGo,
  releaseColumn,
  scrollTopFor,
  slideLeft,
  speedAt,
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

describe("releaseColumn", () => {
  // Three columns, begun on the 11th, and let go going left.
  const flick = (at: number, fields: Partial<LetGo> = {}) =>
    releaseColumn({
      at,
      began: 10,
      landed: 10,
      speed: -1,
      shown: 3,
      last: 100,
      ...fields,
    });

  it("goes to the nearest day when let go slowly", () => {
    const slow = { speed: -0.39 };
    const places = [10.4, 10.6, 11.4].map((at) => flick(at, slow));

    expect(places).toEqual([10, 11, 11]);
  });

  it("goes a screen from where a flick began, the finger's way", () => {
    expect(flick(10.2)).toBe(13);
    expect(flick(9.8, { speed: 1 })).toBe(7);
    expect(flick(10.2, { shown: 1 })).toBe(11);
  });

  it("goes on to the next day once past a screen, never back", () => {
    expect([13, 13.2, 14.8].map((at) => flick(at))).toEqual([13, 14, 15]);
    expect(flick(6.8, { speed: 1 })).toBe(6);
  });

  it("goes back to where it began when flicked against its swipe", () => {
    expect(flick(12, { speed: 1 })).toBe(10);
    expect(flick(8, { speed: -1 })).toBe(10);
    expect(flick(10.3, { speed: 1, shown: 1 })).toBe(10);
  });

  it("counts from the end of a slide it caught", () => {
    // Caught on the way from 10 to 13, then flicked on, or back.
    const caught = { began: 13, landed: 11.5 };

    expect(flick(11.8, caught)).toBe(16);
    expect(flick(11.2, { ...caught, speed: 1 })).toBe(10);
  });

  it("never slides against the finger", () => {
    // Caught, taken on, then flicked back: its slide's end is ahead.
    const caught = { began: 13, landed: 11.5, speed: 1 };

    expect(flick(11.8, caught)).toBe(11);
  });

  it("stops at the calendar's ends", () => {
    expect(flick(99.5, { began: 99, landed: 99 })).toBe(100);
    expect(flick(0.5, { began: 1, landed: 1, speed: 1 })).toBe(0);
  });
});

describe("isDrawn", () => {
  const ends = (left: number, from: number) => {
    const all = Array.from({ length: 60 }, (_, i) => i);
    const drawn = all.filter((i) => isDrawn(i, left, from, 3, 7));
    return [drawn.at(0), drawn.at(-1)];
  };

  it("covers every column a slide passes, and a buffer past both ends", () => {
    expect(ends(20, 20)).toEqual([13, 29]);
    expect(ends(30, 18.5)).toEqual([12, 39]);
    expect(ends(18, 30)).toEqual([11, 39]);
  });
});

describe("slideLeft", () => {
  it("is all at the start and nothing after 300 ms", () => {
    expect([0, 150, 300, 900].map(slideLeft)).toEqual([1, 0.25, 0, 0]);
  });
});

describe("boxText", () => {
  const held = (height: number) => {
    const { lines, lineHeight, isPadded } = boxText(height);
    return [lines, lineHeight, isPadded];
  };

  it("counts whole lines", () => {
    const lines = [19, 33, 34, 64].map((height) => boxText(height).lines);

    expect(lines).toEqual([1, 1, 2, 4]);
  });

  it("keeps 15 minutes' title at the usual zoom, padding given up", () => {
    expect(held(16)).toEqual([1, 14, false]);
  });

  it("holds no line rather than a cut one", () => {
    expect(boxText(15).lines).toBe(0);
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

  it("leaves labels out of hours too short for them", () => {
    expect([64, 20, 19, 8].map(labelEvery)).toEqual([1, 1, 2, 3]);
  });
});
