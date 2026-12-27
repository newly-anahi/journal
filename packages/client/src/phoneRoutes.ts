import { DateTime } from "luxon";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The day a route's `:date` opens: itself, or `today` when it's later or no date. */
export const dayFromParam = (param: string, today: string): string => {
  const isDate =
    DATE_PATTERN.test(param) &&
    DateTime.fromISO(param, { zone: "utc" }).isValid;

  return isDate && param <= today ? param : today;
};

export type PhonePlace = {
  name: unknown;
  /** The route's day, on a day or a question. */
  date?: string;
  /** The tab a day was opened from, or "day" on what a day opened. */
  from?: unknown;
};

/**
 * Where Back goes with nothing open on top: the previous page, the question's
 * day, today, the question sets, habits or notes in Lists, or the app to the
 * background. Lists goes to the previous page only when a day opened it.
 */
export const backStep = (
  place: PhonePlace,
  today: string,
  hasBefore: boolean,
):
  | "previous"
  | "day"
  | "today"
  | "questions"
  | "habits"
  | "notes"
  | "background" => {
  if (place.name === "phone-question") return hasBefore ? "previous" : "day";

  if (place.name === "phone-set") {
    return hasBefore ? "previous" : "questions";
  }
  if (place.name === "phone-notification") {
    return hasBefore ? "previous" : "habits";
  }
  if (place.name === "phone-note") return hasBefore ? "previous" : "notes";

  const fromTab = place.from === "past" || place.from === "week";
  const fromDay =
    (place.name === "phone-lists" || place.name === "phone-day") &&
    place.from === "day";
  if (
    fromDay ||
    place.name === "phone-settings" ||
    (place.name === "phone-day" && fromTab)
  ) {
    return hasBefore ? "previous" : "today";
  }

  const onToday = place.name === "phone-day" && place.date === today;
  return onToday ? "background" : "today";
};

/**
 * The tab lit on a screen, by its route name. A past day lights the tab it was
 * opened from, and none when it was reached from Today.
 */
export const litTab = (place: PhonePlace, today: string): string | null => {
  const { name, date, from } = place;
  if (name === "phone-day") {
    if (date === today) return "phone-day";
    if (from === "past") return "phone-past";
    return from === "week" ? "phone-week" : null;
  }

  if (name === "phone-set" || name === "phone-notification") {
    return "phone-lists";
  }
  if (name === "phone-note") {
    return from === "past" ? "phone-past" : "phone-lists";
  }

  const isTab =
    name === "phone-week" || name === "phone-lists" || name === "phone-past";
  return isTab ? name : null;
};
