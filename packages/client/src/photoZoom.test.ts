// Guards the open photo's zoom: what's under the fingers stays there, no gap
// opens that the photo could fill, and only a hard swipe leaves it.
import { describe, expect, it } from "vitest";

import {
  boundsOf,
  doubleTapped,
  dragged,
  isDoubleTap,
  type Lift,
  pinched,
  placed,
  swipedSlide,
  WHOLE,
  type Zoom,
} from "./photoZoom";

// A 300 by 300 frame with a tall photo in it: 200 wide, gaps at its sides.
const tall = boundsOf(
  { width: 300, height: 300 },
  { width: 300, height: 300 },
  { width: 800, height: 1200 },
  2,
);
// One that fills its frame.
const full = boundsOf(
  { width: 300, height: 200 },
  { width: 300, height: 200 },
  { width: 1200, height: 800 },
  2,
);

// The photo's own point that shows at `screen`.
const under = (zoom: Zoom, screen: { x: number; y: number }) => ({
  x: (screen.x - zoom.x) / zoom.scale,
  y: (screen.y - zoom.y) / zoom.scale,
});

describe("boundsOf", () => {
  it("goes to 4 times, or to the photo's own pixels where that's more", () => {
    expect(tall.photo).toEqual({ width: 200, height: 300 });
    expect(tall.largest).toBe(4);

    const huge = boundsOf(
      { width: 300, height: 200 },
      { width: 300, height: 200 },
      { width: 6000, height: 4000 },
      2,
    );
    expect(huge.largest).toBeCloseTo(10);
  });
});

describe("pinched", () => {
  const from = { middle: { x: 40, y: 20 }, spread: 100 };

  it("keeps the point under the fingers under them as they move", () => {
    const to = { middle: { x: 10, y: -5 }, spread: 250 };
    const zoom = pinched(WHOLE, from, to, full);

    expect(zoom.scale).toBe(2.5);
    const before = under(WHOLE, from.middle);
    const after = under(zoom, to.middle);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);

    // And again, from where it was left.
    const next = { middle: { x: -20, y: 0 }, spread: 300 };
    const again = pinched(zoom, to, next, full);
    expect(under(again, next.middle).x).toBeCloseTo(under(zoom, to.middle).x);
    expect(under(again, next.middle).y).toBeCloseTo(under(zoom, to.middle).y);
  });

  it("stops at whole and at the largest", () => {
    const at = (spread: number) => ({ middle: { x: 40, y: 20 }, spread });

    expect(pinched(WHOLE, from, at(20), full)).toEqual(WHOLE);
    expect(pinched(WHOLE, from, at(900), full).scale).toBe(4);
    expect(pinched(WHOLE, from, at(100.5), full)).toEqual(WHOLE);
  });
});

describe("the edges", () => {
  it("hold a drag both ways", () => {
    const zoom = { scale: 2, x: 0, y: 0 };
    const start = { x: 0, y: 0 };

    const far = dragged(zoom, start, { x: 999, y: 999 }, full);
    expect(far).toEqual({ scale: 2, x: 150, y: 100 });
    const back = dragged(zoom, start, { x: -999, y: -999 }, full);
    expect(back).toEqual({ scale: 2, x: -150, y: -100 });
    const little = dragged(zoom, start, { x: 30, y: -20 }, full);
    expect(little).toEqual({ scale: 2, x: 30, y: -20 });
  });

  it("keep a photo narrower than its frame in the middle until it fills", () => {
    // 260 wide in 300: still gaps.
    expect(placed({ scale: 1.3, x: 50, y: 0 }, tall).x).toBe(0);
    // 400 wide: 50 to spare each way.
    expect(placed({ scale: 2, x: 80, y: 0 }, tall).x).toBe(50);
  });

  it("hold a photo shorter than its frame once it's grown taller", () => {
    // 300 by 200 in a frame 600 tall.
    const wide = boundsOf(
      { width: 300, height: 600 },
      { width: 300, height: 600 },
      { width: 1200, height: 800 },
      2,
    );

    // 400 tall: still gaps.
    expect(placed({ scale: 2, x: 0, y: 90 }, wide).y).toBe(0);
    // 800 tall: 100 to spare each way, so no gap.
    expect(placed({ scale: 4, x: 0, y: 999 }, wide).y).toBe(100);
    expect(placed({ scale: 4, x: 0, y: -999 }, wide).y).toBe(-100);
  });
});

describe("a room smaller than the frame", () => {
  // A screen 600 tall, 100 of it each way for the bars: the photo is 300 by 400.
  const between = boundsOf(
    { width: 300, height: 600 },
    { width: 300, height: 400 },
    { width: 1200, height: 1600 },
    2,
  );

  it("fits the photo to the room, and holds it to the frame's edges", () => {
    expect(between.photo).toEqual({ width: 300, height: 400 });
    // 480 tall: past its room, short of the screen.
    expect(placed({ scale: 1.2, x: 0, y: 90 }, between).y).toBe(0);
    // 800 tall: 100 to spare each way.
    expect(placed({ scale: 2, x: 0, y: 999 }, between).y).toBe(100);
  });

  it("moves nothing as a pinch crosses into zoomed", () => {
    const from = { middle: { x: 100, y: 50 }, spread: 100 };
    const to = (spread: number) => ({ middle: from.middle, spread });

    const first = pinched(WHOLE, from, to(102), between);
    expect(Math.abs(first.x)).toBeLessThan(3);
    expect(first.y).toBeCloseTo(0);
    // Past the frame both ways, the point is exactly under them.
    const far = pinched(WHOLE, from, to(200), between);
    expect(under(far, from.middle)).toEqual(from.middle);
    expect(far.scale).toBe(2);
  });
});

describe("a double tap", () => {
  it("zooms in at its point, and back to whole", () => {
    const point = { x: 30, y: -10 };
    const zoom = doubleTapped(WHOLE, point, full);

    expect(zoom.scale).toBe(2.5);
    expect(under(zoom, point).x).toBeCloseTo(30);
    expect(under(zoom, point).y).toBeCloseTo(-10);
    expect(doubleTapped(zoom, point, full)).toEqual(WHOLE);
    expect(doubleTapped({ scale: 1.2, x: 0, y: 0 }, point, full)).toEqual(
      WHOLE,
    );
  });

  it("is two taps close in time and place", () => {
    const first = { x: 0, y: 0, time: 1000 };

    expect(isDoubleTap(first, { x: 20, y: 0, time: 1200 })).toBe(true);
    expect(isDoubleTap(first, { x: 20, y: 0, time: 1400 })).toBe(false);
    expect(isDoubleTap(first, { x: 90, y: 0, time: 1200 })).toBe(false);
  });
});

describe("a swipe off a zoomed photo's edge", () => {
  // Twice as large: 150 to spare each way, here at the right-hand edge.
  const atRight = { scale: 2, x: -150, y: 0 };
  // Leftwards 200px in 100ms.
  const hard: Lift = {
    zoom: atRight,
    from: { x: 200, y: 100 },
    to: { x: 0, y: 100 },
    time: 100,
    samples: [{ x: 200, time: 0 }],
  };
  const from = (lift: Partial<Lift>, slide = 1) => {
    return swipedSlide({ ...hard, ...lift }, full, slide, 3);
  };

  it("goes on to the next, or back from the other edge", () => {
    expect(from({})).toBe(2);
    expect(
      from({
        zoom: { scale: 2, x: 149.5, y: 0 },
        from: { x: 100, y: 100 },
        to: { x: 300, y: 100 },
        samples: [{ x: 100, time: 0 }],
      }),
    ).toBe(0);
    // Narrower than its frame: at both edges.
    const narrow = { ...hard, zoom: { scale: 1.2, x: 0, y: 0 } };
    expect(swipedSlide(narrow, tall, 1, 3)).toBe(2);
  });

  it("stays when it didn't start at that edge", () => {
    expect(from({ zoom: { scale: 2, x: -140, y: 0 } })).toBeNull();
    expect(from({ zoom: { scale: 2, x: 150, y: 0 } })).toBeNull();
  });

  it("stays when it's slow, short, stopped or mostly upward", () => {
    // 50px every 100ms.
    const steady = [
      { x: 200, time: 0 },
      { x: 150, time: 100 },
    ];
    const slow = { samples: steady, to: { x: 100, y: 100 }, time: 200 };
    expect(from(slow)).toBeNull();
    expect(from({ to: { x: 150, y: 100 }, time: 20 })).toBeNull();
    // An ordinary quick swipe: 0.8px a ms.
    expect(from({ to: { x: 120, y: 100 } })).toBeNull();
    // Fast, then held still.
    const samples = [
      { x: 200, time: 0 },
      { x: 0, time: 50 },
    ];
    expect(from({ samples, time: 300 })).toBeNull();
    expect(from({ to: { x: 0, y: -100 } })).toBeNull();
  });

  it("has nothing past either end", () => {
    expect(from({}, 2)).toBeNull();
  });
});
