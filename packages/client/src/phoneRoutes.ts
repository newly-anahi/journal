import { DateTime } from "luxon";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The day a route's `:date` opens: itself, or `today` when it's no date, or
 * when a question's is a day to come.
 */
export const dayFromParam = (
  param: string,
  today: string,
  name: unknown,
): string => {
  const isDate =
    DATE_PATTERN.test(param) &&
    DateTime.fromISO(param, { zone: "utc" }).isValid;
  const isAhead = name === "phone-question" && param > today;

  return isDate && !isAhead ? param : today;
};

export type PhonePlace = {
  name: unknown;
  /** The route's day, on a day or a question. */
  date?: string;
  /** The screen a day was opened from, or "day" on what a day opened. */
  from?: unknown;
};

/**
 * Where Back goes with nothing open on top: the previous page, the question's
 * day, today, the question sets, habits or notes in Lists, or the app to the
 * background. Lists goes to the previous page only when a day opened it, and
 * the columns when a day or Month did.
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

  const fromScreen = place.from === "week" || place.from === "calendar";
  // A day opens lists, other days and itself in the calendar.
  const opensFromDay = [
    "phone-lists",
    "phone-day",
    "phone-calendar",
    "phone-month",
  ];
  const fromDay =
    opensFromDay.some((name) => name === place.name) && place.from === "day";
  const fromMonth = place.name === "phone-calendar" && place.from === "month";
  if (
    fromDay ||
    fromMonth ||
    place.name === "phone-settings" ||
    (place.name === "phone-day" && fromScreen)
  ) {
    return hasBefore ? "previous" : "today";
  }

  const onToday = place.name === "phone-day" && place.date === today;
  return onToday ? "background" : "today";
};

/**
 * The tab lit on a screen, by its route name. Another day than today lights the
 * tab it was opened from, and none when it was reached from Today.
 */
export const litTab = (place: PhonePlace, today: string): string | null => {
  const { name, date, from } = place;
  if (name === "phone-day") {
    if (date === today) return "phone-day";
    if (from === "calendar") return "phone-calendar";
    return from === "week" ? "phone-week" : null;
  }
  // Month is the Calendar tab's other screen.
  if (name === "phone-calendar" || name === "phone-month") {
    return "phone-calendar";
  }

  return name === "phone-week" || name === "phone-lists" ? name : null;
};
