import { DateTime } from "luxon";

import { type EventSlot, inShell, insertWeeklyEvent } from "./shell";

const GOOGLE_CALENDAR_URL = "https://calendar.google.com/calendar/render";
const GOOGLE_DATE_FORMAT = "yyyyMMdd'T'HHmmss";
// By ISO weekday, Monday first.
const RULE_DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** When the event is held: a time of day, its minutes and ISO weekdays. */
export type EventTimes = { time: string; minutes: number; days: number[] };

// Starts on the next of its days at that time, in this device's zone.
const toSlot = (times: EventTimes, now: DateTime): EventSlot => {
  const [hour, minute] = times.time.split(":").map(Number);
  const nextWeek = Array.from({ length: 8 }, (_, ahead) => {
    const day = now.plus({ days: ahead });

    return day.set({ hour, minute, second: 0, millisecond: 0 });
  });
  const first = nextWeek.find(
    (at) => at > now && times.days.includes(at.weekday),
  )!;

  return { start: first.toMillis(), minutes: times.minutes, days: times.days };
};

const toCalendarUrl = (title: string, slot?: EventSlot): URL => {
  const url = new URL(GOOGLE_CALENDAR_URL);
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", title);
  if (slot === undefined) {
    url.searchParams.set("recur", "RRULE:FREQ=WEEKLY");
    return url;
  }

  const start = DateTime.fromMillis(slot.start);
  const end = start.plus({ minutes: slot.minutes });
  const dates = [start, end].map((at) => at.toFormat(GOOGLE_DATE_FORMAT));
  url.searchParams.set("dates", dates.join("/"));
  url.searchParams.set("ctz", start.zoneName!);

  const byDay = slot.days.map((day) => RULE_DAYS[day - 1]).join(",");
  url.searchParams.set("recur", `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);

  return url;
};

/**
 * Opens a new weekly calendar event named `title`: Google Calendar in a new tab,
 * or the calendar app in the Android app. `times` needs at least one day.
 */
export const blockTime = async (
  title: string,
  times?: EventTimes,
): Promise<void> => {
  const slot = times === undefined ? undefined : toSlot(times, DateTime.now());

  // The app's WebView has no tabs.
  if (inShell) {
    await insertWeeklyEvent(title, slot);
    return;
  }

  window.open(toCalendarUrl(title, slot), "_blank", "noopener");
};
