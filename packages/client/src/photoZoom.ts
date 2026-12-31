// The open photo's zoom as numbers: what a pinch, a drag and a double tap do.
// Lengths are CSS px. Points are measured from the frame's middle.

import { clamp } from "./calendarGesture";
import { directionOf, type Sample, speedAt } from "./swipeGesture";

/** `x`, `y`: how far the photo's middle stands from the frame's. */
export type Zoom = { scale: number; x: number; y: number };
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

/** The frame that holds the edges, the whole photo, and the largest scale. */
export type Bounds = { frame: Size; photo: Size; largest: number };

export const WHOLE: Zoom = { scale: 1, x: 0, y: 0 };

const LARGEST_SCALE = 4;
const TAPPED_SCALE = 2.5;
// This near whole is whole: a swipe would wait on a zoom nobody sees.
const NEAR_WHOLE = 1.01;

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 40;

// How hard a swipe off a zoomed photo's edge has to be.
const HARD_SPEED = 1.2; // px a ms, as it lifts
const HARD_PX = 60;
const EDGE_SLACK_PX = 1;

/** A photo shows whole inside `room`, in the middle of its `frame`. */
export const boundsOf = (
  frame: Size,
  room: Size,
  natural: Size,
  pixelRatio: number,
): Bounds => {
  const fit = Math.min(
    room.width / natural.width,
    room.height / natural.height,
  );
  const photo = { width: natural.width * fit, height: natural.height * fit };
  // One photo pixel on each screen pixel.
  const actual = 1 / (fit * pixelRatio);

  return { frame, photo, largest: Math.max(LARGEST_SCALE, actual) };
};

// As far off the middle as leaves no gap the photo could fill.
const within = (offset: number, shown: number, frame: number): number => {
  const spare = Math.max(0, (shown - frame) / 2);
  return clamp(offset, -spare, spare);
};

/** `zoom` brought inside its limits and the frame's edges. */
export const placed = (zoom: Zoom, bounds: Bounds): Zoom => {
  const { frame, photo, largest } = bounds;
  const wanted = clamp(zoom.scale, 1, largest);
  if (wanted < NEAR_WHOLE) return WHOLE;

  const x = within(zoom.x, photo.width * wanted, frame.width);
  const y = within(zoom.y, photo.height * wanted, frame.height);

  return { scale: wanted, x, y };
};

// The zoom at `scale` that shows at `to` what `zoom` shows at `from`.
const movedTo = (zoom: Zoom, from: Point, to: Point, scale: number): Zoom => {
  const grown = scale / zoom.scale;

  return {
    scale,
    x: to.x - (from.x - zoom.x) * grown,
    y: to.y - (from.y - zoom.y) * grown,
  };
};

/** Two fingers: the point between them and how far apart they are. */
export type Fingers = { middle: Point; spread: number };

/** The zoom once fingers that were at `from`, showing `zoom`, are at `to`. */
export const pinched = (
  zoom: Zoom,
  from: Fingers,
  to: Fingers,
  bounds: Bounds,
): Zoom => {
  const wanted = (zoom.scale * to.spread) / from.spread;
  const scale = clamp(wanted, 1, bounds.largest);

  return placed(movedTo(zoom, from.middle, to.middle, scale), bounds);
};

/** The zoom once a finger that was at `from` is at `to`. */
export const dragged = (
  zoom: Zoom,
  from: Point,
  to: Point,
  bounds: Bounds,
): Zoom => {
  return placed(movedTo(zoom, from, to, zoom.scale), bounds);
};

/** A double tap at `point`: in around it, or back to whole when zoomed. */
export const doubleTapped = (
  zoom: Zoom,
  point: Point,
  bounds: Bounds,
): Zoom => {
  if (zoom.scale > 1) return WHOLE;

  const scale = Math.min(TAPPED_SCALE, bounds.largest);
  return placed(movedTo(zoom, point, point, scale), bounds);
};

export type Tap = Point & { time: number };

export const isDoubleTap = (first: Tap, second: Tap): boolean => {
  const apart = Math.hypot(second.x - first.x, second.y - first.y);

  return second.time - first.time <= DOUBLE_TAP_MS && apart <= DOUBLE_TAP_PX;
};

/** A lone finger's drag, from its touch to its lift. */
export type Lift = {
  /** The zoom as it touched. */
  zoom: Zoom;
  from: Point;
  to: Point;
  time: number;
  /** Where it was before, oldest first. */
  samples: Sample[];
};

/**
 * The slide a hard swipe off a zoomed photo's edge goes to, from `slide` of
 * `total`. Null when it was an ordinary drag, or nothing is on that side.
 */
export const swipedSlide = (
  lift: Lift,
  bounds: Bounds,
  slide: number,
  total: number,
): number | null => {
  const { zoom, from, to, time, samples } = lift;
  const dx = to.x - from.x;
  const isSideways = directionOf(dx, to.y - from.y) === "sideways";
  if (zoom.scale <= 1 || !isSideways || Math.abs(dx) < HARD_PX) return null;

  // A finger going left brings the next one.
  const way = dx < 0 ? 1 : -1;
  const shown = bounds.photo.width * zoom.scale;
  const spare = Math.max(0, (shown - bounds.frame.width) / 2);
  // How far the photo could still have gone the finger's way.
  const room = spare - zoom.x * -way;
  const speed = speedAt(samples, to.x, time) * -way;
  if (room > EDGE_SLACK_PX || speed < HARD_SPEED) return null;

  const next = slide + way;
  return next >= 0 && next < total ? next : null;
};
