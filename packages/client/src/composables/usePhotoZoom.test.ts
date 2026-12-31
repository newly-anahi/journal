// Guards the fingers on the open photo: a scroll wins over a late pinch, a zoom
// outlives its fingers, and no other photo inherits it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";

import { usePhotoZoom } from "./usePhotoZoom";

// A 300 by 200 frame at the screen's corner, its photo filling it.
let left = 0;
const frame = {
  querySelector: () => ({
    naturalWidth: 1200,
    naturalHeight: 800,
    offsetWidth: 300,
    offsetHeight: 200,
  }),
  getBoundingClientRect: () => ({ left, top: 0, width: 300, height: 200 }),
} as unknown as HTMLElement;
const row = {
  getBoundingClientRect: () => ({ left: 0 }),
} as unknown as HTMLElement;

type Finger = [id: number, x: number, y: number];

const event = (
  fingers: Finger[],
  time = 0,
  cancelable = true,
  lifted: Finger[] = [],
) => {
  const touchesOf = (list: Finger[]) =>
    list.map(([identifier, clientX, clientY]) => ({
      identifier,
      clientX,
      clientY,
    }));
  const targetTouches = touchesOf(fingers);
  return {
    currentTarget: frame,
    targetTouches,
    touches: targetTouches,
    changedTouches: touchesOf(lifted),
    timeStamp: time,
    cancelable,
    preventDefault: vi.fn(),
  } as unknown as TouchEvent & { preventDefault: ReturnType<typeof vi.fn> };
};

const shown = ref("a");
const go = vi.fn();
let scope = effectScope();

const open = () => {
  return scope.run(() =>
    usePhotoZoom({
      shownId: () => shown.value,
      row: () => row,
      place: () => ({ slide: 0, total: 2 }),
      go,
    }),
  )!;
};

beforeEach(() => {
  left = 0;
  shown.value = "a";
  go.mockClear();
  scope = effectScope();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("window", {
    devicePixelRatio: 2,
    matchMedia: () => ({ matches: false }),
  });
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});

const APART: Finger[] = [
  [1, 100, 100],
  [2, 200, 100],
];
const WIDE: Finger[] = [
  [1, 50, 100],
  [2, 250, 100],
];

const pinch = (zoom: ReturnType<typeof open>) => {
  zoom.onTouchStart(event([APART[0]!]), "a");
  zoom.onTouchStart(event(APART), "a");
  zoom.onTouchMove(event(WIDE));
};

const lift = (zoom: ReturnType<typeof open>) => {
  zoom.onTouchEnd(event([WIDE[1]!]));
  zoom.onTouchEnd(event([]));
};

describe("usePhotoZoom", () => {
  it("keeps size and place once the fingers lift, then drags on", () => {
    const zoom = open();
    pinch(zoom);
    const pinched = zoom.styleOf("a")!.transform;
    expect(pinched).toBe("translate(0px, 0px) scale(2)");

    // One lifts: the other goes on without a jump.
    zoom.onTouchEnd(event([WIDE[1]!]));
    expect(zoom.styleOf("a")!.transform).toBe(pinched);
    zoom.onTouchMove(event([[2, 230, 90]]));
    zoom.onTouchEnd(event([]));

    const moved = "translate(-20px, -10px) scale(2)";
    expect(zoom.styleOf("a")!.transform).toBe(moved);
    zoom.onTouchStart(event([[3, 0, 0]]), "a");
    zoom.onTouchEnd(event([]));
    expect(zoom.styleOf("a")!.transform).toBe(moved);
  });

  it("leaves one finger on a whole photo to the browser", () => {
    const zoom = open();
    const start = event([[1, 100, 100]]);
    const move = event([[1, 40, 100]]);
    zoom.onTouchStart(start, "a");
    zoom.onTouchMove(move);

    expect(start.preventDefault).not.toHaveBeenCalled();
    expect(move.preventDefault).not.toHaveBeenCalled();
    expect(zoom.isZoomed.value).toBe(false);
  });

  it("starts no pinch during a scroll, or between two slides", () => {
    const zoom = open();
    zoom.onTouchStart(event([APART[0]!]), "a");
    zoom.onTouchStart(event(APART, 0, false), "a");
    zoom.onTouchMove(event(WIDE, 0, false));
    expect(zoom.isZoomed.value).toBe(false);

    left = -40;
    pinch(zoom);
    expect(zoom.isZoomed.value).toBe(false);
  });

  it("zooms on a double tap and back, and not on one", () => {
    const zoom = open();
    const tap = (time: number) => {
      zoom.onTouchStart(event([[1, 150, 100]], time), "a");
      const end = event([], time + 50);
      zoom.onTouchEnd(end);
      return end;
    };
    expect(tap(0).preventDefault).not.toHaveBeenCalled();
    expect(zoom.isZoomed.value).toBe(false);
    // No click follows it onto a bar.
    expect(tap(150).preventDefault).toHaveBeenCalled();
    expect(zoom.styleOf("a")).toEqual({
      transform: "translate(0px, 0px) scale(2.5)",
      transition: "transform 200ms ease-out",
    });

    tap(1000);
    tap(1150);
    expect(zoom.isZoomed.value).toBe(false);
  });

  it("goes on after a hard swipe from the edge, not after a pinch", () => {
    const zoom = open();
    pinch(zoom);
    // Off the pinch's finger that stays.
    zoom.onTouchEnd(event([WIDE[1]!]));
    zoom.onTouchMove(event([[2, 0, 100]], 50));
    zoom.onTouchEnd(event([], 60, true, [[2, -90, 100]]));
    expect(go).not.toHaveBeenCalled();

    // Now at that edge, with a new finger.
    zoom.onTouchStart(event([[3, 250, 100]], 1000), "a");
    zoom.onTouchMove(event([[3, 150, 100]], 1080));
    zoom.onTouchEnd(event([], 1100, true, [[3, 50, 100]]));
    expect(go).toHaveBeenCalledExactlyOnceWith(1, "smooth");
    // Left zoomed until the row gets there.
    expect(zoom.isZoomed.value).toBe(true);
  });

  it("takes no swipe from a cancelled touch", () => {
    const zoom = open();
    pinch(zoom);
    lift(zoom);
    zoom.onTouchStart(event([[3, 250, 100]]), "a");
    zoom.onTouchMove(event([[3, -250, 100]], 20));
    zoom.onTouchEnd(event([], 30, true, [[3, -250, 100]]));
    go.mockClear();

    zoom.onTouchStart(event([[4, 250, 100]], 1000), "a");
    zoom.onTouchCancel();
    zoom.onTouchEnd(event([], 1020, true, [[4, 100, 100]]));
    expect(go).not.toHaveBeenCalled();
  });

  it("starts another photo whole", async () => {
    const zoom = open();
    pinch(zoom);
    lift(zoom);

    shown.value = "b";
    await nextTick();

    expect(zoom.isZoomed.value).toBe(false);
    expect(zoom.styleOf("b")!.transform).toBeUndefined();
    expect(zoom.styleOf("a")).toBeUndefined();
  });
});
