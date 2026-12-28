// A swiping finger as numbers: which way it goes, and how fast it lets go.
// Lengths are CSS px.

// ============= Tuned on the phone =============

/** How long what's swiped takes to slide into place once let go. */
export const SLIDE_MS = 300;
/** How long a screen is left alone before those beside it are made. */
export const STILL_MS = 300;
/** A finger at least this fast as it lifts has flicked, in px a ms. */
export const FLICK_SPEED = 0.4;
/** How far back a lifting finger's speed is taken over. */
const SPEED_MS = 100;

// ============= Set =============

// Sideways is within this of level, all else up or down.
const SIDEWAYS_DEGREES = 30;
// A finger that moved less has no direction yet.
const DECIDE_PX = 5;

/** The way a finger that moved `dx` and `dy` is going, null for too soon. */
export const directionOf = (
  dx: number,
  dy: number,
): "sideways" | "vertical" | null => {
  if (Math.hypot(dx, dy) < DECIDE_PX) return null;

  const slope = Math.tan((SIDEWAYS_DEGREES * Math.PI) / 180);
  return Math.abs(dy) <= Math.abs(dx) * slope ? "sideways" : "vertical";
};

/** Where a finger was, at `time` in ms. */
export type Sample = { x: number; time: number };

/**
 * The speed of a finger lifting at `x` at `time`, over its last moments, in px a
 * ms, under 0 going left. `samples` are where it was before, oldest first.
 */
export const speedAt = (samples: Sample[], x: number, time: number): number => {
  const since = time - SPEED_MS;
  const earlier = [...samples].reverse().find((s) => s.time <= since);
  const from = earlier ?? samples.at(0);
  if (from === undefined || time <= from.time) return 0;

  // Still until it moved on: an older sample is where it was `since`.
  return (x - from.x) / Math.min(time - from.time, SPEED_MS);
};
