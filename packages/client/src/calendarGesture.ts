// The calendar's touches as numbers: how the columns follow a finger, and what
// a pinch does. Lengths are CSS px.

import { directionOf, FLICK_SPEED, SLIDE_MS } from "./swipeGesture";

export const DEFAULT_HOUR = 64;
const TALLEST_HOUR = 2 * DEFAULT_HOUR;
const LABEL_PX = 20;
// A box's line of text, and the tightest one that shows its letters whole.
const BOX_LINE_PX = 15;
const TIGHT_LINE_PX = 14;
// A box's border, and its padding, above and below together.
const BOX_BORDER_PX = 2;
const BOX_PADDING_PX = 2;
// In columns: a place this near a whole one is on it.
export const ON_COLUMN = 0.01;

export const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value));
};

// ============= Swiping =============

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

// ============= Letting go =============

/** A swipe as its finger lifts. Places are left columns. */
export type LetGo = {
  /** Where the columns show now. */
  at: number;
  /** The whole column it counts from: a caught slide's end. */
  began: number;
  /** Where they showed as the finger landed. */
  landed: number;
  /** The finger's speed, from `speedAt`. */
  speed: number;
  shown: number;
  /** The last left column there is. */
  last: number;
};

/**
 * The left column the columns slide to. Let go slowly: the nearest. Flicked: a
 * screen from `began` the finger's way, never against it.
 */
export const releaseColumn = (swipe: LetGo): number => {
  const { at, began, landed, speed, shown, last } = swipe;
  const within = (column: number) => clamp(column, 0, last);
  if (Math.abs(speed) < FLICK_SPEED) return within(Math.round(at));

  // A finger going left brings later days.
  const way = speed < 0 ? 1 : -1;
  const ahead =
    way > 0 ? Math.ceil(at - ON_COLUMN) : Math.floor(at + ON_COLUMN);
  const isFlickedBack = (at - landed) * way < -ON_COLUMN;
  const isPastScreen = Math.abs(at - began) > shown - ON_COLUMN;

  let target = began + way * shown;
  if (isFlickedBack) target = began;
  else if (isPastScreen) target = ahead;
  // A caught slide's end may be behind the finger.
  if ((target - at) * way < -ON_COLUMN) target = ahead;

  return within(target);
};

/**
 * Whether column `index` is to have its content: within `buffer` of those from
 * `from`, where a slide set out, to `left`, where it ends.
 */
export const isDrawn = (
  index: number,
  left: number,
  from: number,
  shown: number,
  buffer: number,
): boolean => {
  const first = Math.min(left, from) - buffer;
  const last = Math.max(left, from) + shown - 1 + buffer;

  return index >= first && index <= last;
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

/**
 * How a box `height` px tall holds its text: in whole `lines`, none when not one
 * fits. A short one gives up its padding and takes a tighter line.
 */
export const boxText = (height: number) => {
  // Nudged, as a height worked out from minutes can fall a hair short.
  const inside = height - BOX_BORDER_PX + 0.01;
  const padded = inside - BOX_PADDING_PX;

  if (padded >= BOX_LINE_PX) {
    const lines = Math.floor(padded / BOX_LINE_PX);
    return { lines, lineHeight: BOX_LINE_PX, isPadded: true };
  }
  const lines = inside >= TIGHT_LINE_PX ? 1 : 0;
  const lineHeight = Math.min(BOX_LINE_PX, Math.floor(inside));

  return { lines, lineHeight, isPadded: false };
};

/** Every how many hours the gutter has room for a label. */
export const labelEvery = (hour: number): number => {
  return [1, 2, 3, 4].find((step) => step * hour >= LABEL_PX) ?? 6;
};
