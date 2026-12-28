// The calendar's touches as numbers: which way one goes, how the columns follow
// it, and what a pinch does. Lengths are CSS px.

// ============= Tuned on the phone =============

/** How long the columns take to slide to a day once let go. */
const SLIDE_MS = 300;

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
/** A box's line of text. */
export const BOX_LINE_PX = 15;
// A box's border and padding, above and below together.
const BOX_EDGE_PX = 4;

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

/** A finger down on the columns, and the one way it goes. */
export type Drag = {
  /** Where it landed. */
  x: number;
  y: number;
  way: "sideways" | "vertical" | null;
  /** The finger's place and the columns' that sideways counts from. */
  from: { x: number; column: number };
};

export const startDrag = (x: number, y: number, column: number): Drag => {
  return { x, y, way: null, from: { x, column } };
};

/**
 * The drag with its finger now at `x`, `y`, and the left column that puts it
 * at, in columns, null when they're not to move. Its way is decided once.
 * Sideways the columns follow the finger one to one, up to `last`.
 */
export const dragTo = (
  drag: Drag,
  x: number,
  y: number,
  columnWidth: number,
  last: number,
): { drag: Drag; column: number | null } => {
  const way = drag.way ?? directionOf(x - drag.x, y - drag.y);
  if (way !== "sideways") return { drag: { ...drag, way }, column: null };

  // A finger going left brings later days.
  const wanted = drag.from.column + (drag.from.x - x) / columnWidth;
  const column = clamp(wanted, 0, last);
  // Past an end nothing moves, and coming back counts from there.
  const from = column === wanted ? drag.from : { x, column };

  return { drag: { ...drag, way, from }, column };
};

/** The share of a slide still to go, `elapsed` ms after it began. */
export const slideLeft = (elapsed: number): number => {
  return (1 - clamp(elapsed / SLIDE_MS, 0, 1)) ** 2;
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

/** The lines of text a box `height` px tall holds whole, one at least. */
export const boxLines = (height: number): number => {
  // Nudged, as a height worked out from minutes can fall a hair short.
  const lines = Math.floor((height - BOX_EDGE_PX + 0.01) / BOX_LINE_PX);

  return Math.max(1, lines);
};

/** Every how many hours the gutter has room for a label. */
export const labelEvery = (hour: number): number => {
  return [1, 2, 3, 4].find((step) => step * hour >= LABEL_PX) ?? 6;
};
