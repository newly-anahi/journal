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
  /** The tab a day was opened from. */
  from?: unknown;
};

/**
 * Where Back goes with nothing open on top: the previous page, the question's
 * day, today, Settings, or the app to the background.
 */
export const backStep = (
  place: PhonePlace,
  today: string,
  hasBefore: boolean,
): "previous" | "day" | "today" | "settings" | "background" => {
  if (place.name === "phone-question") return hasBefore ? "previous" : "day";

  if (place.name === "phone-sets" || place.name === "phone-set") {
    return hasBefore ? "previous" : "settings";
  }

  const fromTab = place.from === "past" || place.from === "week";
  if (
    place.name === "phone-settings" ||
    (place.name === "phone-day" && fromTab)
  ) {
    return hasBefore ? "previous" : "today";
  }

  const onToday = place.name === "phone-day" && place.date === today;
  return onToday ? "background" : "today";
};
