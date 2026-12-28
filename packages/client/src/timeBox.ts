// The box dragged out in the calendar for a new thing's time, as numbers: where
// each kind of drag puts it. Lengths are CSS px.

import { DAY_MINUTES, SHORTEST_MINUTES } from "./dayColumn";

/** A day and the minutes on its clock, `end` up to the next midnight. */
export type TimeBox = { date: string; start: number; end: number };

/** What of the box a finger landed on: all of it, or one end's handle. */
export type BoxPart = "move" | "start" | "end";

const NEW_MINUTES = 60;
const TAP_STEP = 30;
// Start and end alike on the clock mean no length: never a whole day.
const LONGEST_MINUTES = DAY_MINUTES - SHORTEST_MINUTES;
// How far a handle hangs past the box.
const HANDLE_PX = 44;
// In columns: a place this near a whole one is on it.
const ON_COLUMN = 0.01;

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value));
};

/** The half hour at or before `offset` down a day drawn `height` tall. */
export const tappedStart = (offset: number, height: number): number => {
  const minutes = (offset / height) * DAY_MINUTES;
  const start = Math.floor(minutes / TAP_STEP) * TAP_STEP;

  return clamp(start, 0, DAY_MINUTES - TAP_STEP);
};

/** A box from `start`, moved earlier where its length passes midnight. */
export const boxAt = (
  date: string,
  start: number,
  length = NEW_MINUTES,
): TimeBox => {
  const from = clamp(start, 0, DAY_MINUTES - length);

  return { date, start: from, end: from + length };
};

/** `box` once the finger on `part` is `down` px below where it landed. */
export const draggedBox = (
  box: TimeBox,
  part: BoxPart,
  down: number,
  hourHeight: number,
): TimeBox => {
  const minutes = (down / hourHeight) * 60;
  const by = Math.round(minutes / SHORTEST_MINUTES) * SHORTEST_MINUTES;
  const { date, start, end } = box;

  switch (part) {
    case "move":
      return boxAt(date, start + by, end - start);
    case "start": {
      const first = Math.max(0, end - LONGEST_MINUTES);
      const next = clamp(start + by, first, end - SHORTEST_MINUTES);
      return { date, start: next, end };
    }
    case "end": {
      const last = Math.min(DAY_MINUTES, start + LONGEST_MINUTES);
      const next = clamp(end + by, start + SHORTEST_MINUTES, last);
      return { date, start, end: next };
    }
  }
};

/**
 * The date under a finger `offset` px right of where the columns start, `at`
 * columns scrolled: one of those on the screen, never before `today`.
 */
export const dateUnder = (finger: {
  offset: number;
  width: number;
  at: number;
  shown: number;
  dates: string[];
  today: string;
}): string => {
  const { offset, width, at, shown, dates, today } = finger;
  const whole = Math.round(at);
  const first = Math.abs(at - whole) < ON_COLUMN ? whole : at;
  const place = clamp(offset / width, 0, shown - ON_COLUMN);
  const date = dates[Math.floor(first + place)];

  return date === undefined || date < today ? today : date;
};

/**
 * The scroll that shows what spans `top` to `bottom` px down the content, under
 * a head `head` tall, with room for a handle below. Else its top.
 */
export const scrollToShow = (view: {
  scrollTop: number;
  height: number;
  head: number;
  top: number;
  bottom: number;
}): number => {
  const { scrollTop, height, head, top, bottom } = view;
  const down = Math.max(scrollTop, bottom + HANDLE_PX - height);

  return Math.min(down, top - head);
};
