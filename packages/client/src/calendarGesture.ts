// The calendar's touches as numbers: which way one goes, how the columns follow
// it, and what a pinch does. Lengths are CSS px.

// ============= Tuned on the phone =============

/** The pull one day takes, as a share of the grid's width. */
const PULL_SHARE = 0.25;
/** How far of a column a day's whole pull moves them. */
const SPRING = 0.35;
/** How long the columns take to run to the day they snapped to. */
const SNAP_MS = 120;

// ============= Set =============

// Sideways is within this of level, all else up or down.
const SIDEWAYS_DEGREES = 30;
// A finger that moved less has no direction yet.
const DECIDE_PX = 5;
export const DEFAULT_HOUR = 64;
const TALLEST_HOUR = 2 * DEFAULT_HOUR;
const FULL_BOX_PX = 48;
// One line of a title and its border.
const LEAST_BOX_PX = 20;
const LABEL_PX = 20;

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value));
};

// ============= Swiping =============

/** The way a finger that moved `dx` and `dy` is going, null for too soon. */
export const directionOf = (
  dx: number,
  dy: number,
): "sideways" | "vertical" | null => {
  if (Math.hypot(dx, dy) < DECIDE_PX) return null;

  const slope = Math.tan((SIDEWAYS_DEGREES * Math.PI) / 180);
  return Math.abs(dy) <= Math.abs(dx) * slope ? "sideways" : "vertical";
};

/** `index` as a left column that leaves all `shown` among `count`. */
export const clampColumn = (
  index: number,
  shown: number,
  count: number,
): number => {
  return clamp(index, 0, count - shown);
};

export type Pull = {
  /** The left column held: where letting go leaves it. */
  day: number;
  /** The finger's place when the day was taken. */
  from: number;
  /** The left columns this swipe can reach. */
  first: number;
  last: number;
};

/** A swipe starting with `left` on the left. A lone column moves one day. */
export const startPull = (
  left: number,
  finger: number,
  shown: number,
  count: number,
): Pull => {
  const end = count - shown;
  const first = shown === 1 ? Math.max(0, left - 1) : 0;
  const last = shown === 1 ? Math.min(end, left + 1) : end;

  return { day: left, from: finger, first, last };
};

/**
 * The swipe with its finger now at `finger`, and how many columns past the
 * held day they sit. Every day is its own spring, tight and then looser, and a
 * whole pull snaps to the next one.
 */
export const pullTo = (
  pull: Pull,
  finger: number,
  gridWidth: number,
): { pull: Pull; offset: number } => {
  const unit = gridWidth * PULL_SHARE;
  const { first, last } = pull;
  let { day, from } = pull;
  const reaches = (to: number) => to >= first && to <= last;

  // A finger going left brings later days.
  let pulled = from - finger;
  while (Math.abs(pulled) >= unit && reaches(day + Math.sign(pulled))) {
    day += Math.sign(pulled);
    from -= Math.sign(pulled) * unit;
    pulled = from - finger;
  }
  // Past the last one nothing moves, and pulling back counts from here.
  if (!reaches(day + Math.sign(pulled))) {
    from = finger;
    pulled = 0;
  }
  const offset = Math.sign(pulled) * SPRING * (pulled / unit) ** 2;

  return { pull: { day, from, first, last }, offset };
};

/** The share of a run still to go, `elapsed` ms after it began. */
export const runLeft = (elapsed: number): number => {
  return (1 - clamp(elapsed / SNAP_MS, 0, 1)) ** 2;
};

// ============= Zooming =============

/**
 * An hour's height once fingers `spread` apart are `nextSpread` apart: from
 * `fit`, a whole day on the screen, to twice the usual.
 */
export const zoomedHour = (
  hour: number,
  spread: number,
  nextSpread: number,
  fit: number,
): number => {
  return clamp((hour * nextSpread) / spread, fit, TALLEST_HOUR);
};

/** The hours into the day at `below` px under the columns' heads. */
export const hoursAt = (
  scrollTop: number,
  below: number,
  hour: number,
): number => {
  return (scrollTop + below) / hour;
};

/** The scroll that puts `hours` into the day at `below`. */
export const scrollTopFor = (
  hours: number,
  below: number,
  hour: number,
): number => {
  return hours * hour - below;
};

/** The minutes the smallest box takes: readable, and no more than it must. */
export const leastMinutes = (hour: number): number => {
  const height = clamp(hour * 0.75, LEAST_BOX_PX, FULL_BOX_PX);

  return (height / hour) * 60;
};

/** Every how many hours the gutter has room for a label. */
export const labelEvery = (hour: number): number => {
  return [1, 2, 3, 4].find((step) => step * hour >= LABEL_PX) ?? 6;
};
