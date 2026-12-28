import { DateTime } from "luxon";

import { formatHeaderDay, formatWeekOf } from "./dates";
import { LIST_PLACES } from "./listPlaces";
import { FLICK_SPEED } from "./swipeGesture";
import { shiftWeek, weekFromQuery } from "./weekReview";

// How much of the finger shows where there's nothing to go to.
const NOWHERE_SHARE = 0.2;

type Query = Record<string, string | null | (string | null)[] | undefined>;

/** A screen one swipe away: its name in words, and its address. */
export type Beside = {
  label: string;
  to: { name: string; params?: { date: string }; query: Query };
};

export type Sides = { previous: Beside | null; next: Beside | null };

const dayBeside = (
  date: string,
  days: number,
  query: Query,
  today: string,
): Beside => {
  const day = DateTime.fromISO(date, { zone: "utc" });
  const other = day.plus({ days }).toISODate()!;
  const to = { name: "phone-day", params: { date: other }, query };

  return { label: formatHeaderDay(other, today), to };
};

const weekBeside = (week: string, weeks: number, today: string): Beside => {
  const other = shiftWeek(week, weeks);
  const to = { name: "phone-week", query: { week: other } };

  return { label: formatWeekOf(other, today), to };
};

// Lessons share the notes' place. An unknown list is the todos'.
const listIndex = (list: Query[string]): number => {
  const value = list === "lessons" ? "notes" : list;
  const found = LIST_PLACES.findIndex((p) => p.value === value);

  return Math.max(0, found);
};

// Null past the first and last: no wrap.
const listBeside = (index: number, from: Query[string]): Beside | null => {
  const place = index < 0 ? undefined : LIST_PLACES[index];
  if (place === undefined) return null;

  const query = { list: place.value, from };
  return { label: place.label, to: { name: "phone-lists", query } };
};

/** What a day, a week or a list has on each side. Null on any other screen. */
export const sidesOf = (
  place: { name: unknown; date: string; query: Query },
  today: string,
): Sides | null => {
  const { name, date, query } = place;
  if (name === "phone-day") {
    return {
      previous: dayBeside(date, -1, query, today),
      next: dayBeside(date, 1, query, today),
    };
  }
  if (name === "phone-week") {
    const week = weekFromQuery(query.week, today);
    return {
      previous: weekBeside(week, -1, today),
      next: weekBeside(week, 1, today),
    };
  }
  if (name !== "phone-lists") return null;

  const index = listIndex(query.list);

  return {
    previous: listBeside(index - 1, query.from),
    next: listBeside(index + 1, query.from),
  };
};

/** A route's address, as far as its page goes. */
type Address = {
  name?: unknown;
  params: { date?: string | string[] };
  query: Query;
};

const placeAt = ({ name, params, query }: Address) => {
  const date = [params.date].flat().at(0) ?? "";

  return { name, date, query };
};

/** `sidesOf` for a route's address. */
export const sidesAt = (address: Address, today: string): Sides | null => {
  return sidesOf(placeAt(address), today);
};

/** Names the page an address shows: one day, week, list or other screen. */
export const pageKeyOf = (address: Address, today: string): string => {
  const { name, date, query } = placeAt(address);
  // A day's questions open over it.
  if (date !== "") return date;
  if (name === "phone-week") return `week:${weekFromQuery(query.week, today)}`;
  if (name === "phone-lists") {
    return `list:${LIST_PLACES[listIndex(query.list)]!.value}`;
  }

  return String(name);
};

/**
 * Where a swipe let go `dx` px from where it began goes: 1 next, -1 previous,
 * 0 nowhere. Past half of `width` it goes on. A flick decides by its own way.
 * `from` is how far the screen already showed moved as the finger took it.
 */
export const swipeStep = (
  dx: number,
  speed: number,
  width: number,
  from = 0,
): -1 | 0 | 1 => {
  if (dx === 0) return 0;
  const isFlick = Math.abs(speed) >= FLICK_SPEED;
  // Flicked back.
  if (isFlick && speed * dx < 0) return 0;
  const at = from + dx;
  if (!isFlick && Math.abs(at) <= width / 2) return 0;

  // A finger going left brings the next.
  return (isFlick ? dx : at) < 0 ? 1 : -1;
};

/** How far the screen shows moved: all of `dx`, only a little with no side. */
export const shownOffset = (dx: number, sides: Sides): number => {
  const side = dx < 0 ? sides.next : sides.previous;

  return side === null ? dx * NOWHERE_SHARE : dx;
};
