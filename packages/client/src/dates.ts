import { DateTime } from "luxon";

// Every date format the UI shows, in one place.
const DISPLAY_DATE_FORMAT = "MMMM d, yyyy";
const SHORT_WEEKDAY_FORMAT = "ccc";
const FULL_DAY_FORMAT = "cccc d LLLL yyyy";
/** ISO weekdays in the order shown, Sunday first. Stored ones stay ISO. */
export const WEEKDAYS_SHOWN = [7, 1, 2, 3, 4, 5, 6];
const HEADER_DAY_FORMAT = "ccc d LLL";
const DAY_OF_MONTH_FORMAT = "ccc d";
const CHANGED_DAY_FORMAT = "LLL d";
const RECORDING_TIME_FORMAT = "d LLL, h:mm a";
const VOICE_NOTE_NAME_FORMAT = "yyyy-MM-dd-'voice-note'-HHmm";
// How a time is shown. What's stored stays "HH:mm".
const TIME_FORMAT = "h:mm a";
// –
const RANGE_DASH = "\u2013";
// Fewer days in a row are named one by one.
const MIN_RANGE_DAYS = 3;

/** "July 19, 2026" from a `YYYY-MM-DD` date: an entry's default name and the export. */
export const formatDisplayDate = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(
    DISPLAY_DATE_FORMAT,
  );
};

/** "Sun" from a `YYYY-MM-DD` date: the day a task is carried over from. */
export const formatShortWeekday = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(
    SHORT_WEEKDAY_FORMAT,
  );
};

const dayAfter = (day: number): number => {
  return (day % 7) + 1;
};

// The picked days in a row from `start`. Never ends when all seven are.
const runFrom = (start: number, picked: Set<number>): number[] => {
  const run: number[] = [];
  for (let day = start; picked.has(day); day = dayAfter(day)) {
    run.push(day);
  }

  return run;
};

const formatRun = (run: number[]): string => {
  const names = run.map((day) => formatIsoWeekday(day));
  if (run.length < MIN_RANGE_DAYS) return names.join(", ");

  return `${names.at(0)}${RANGE_DASH}${names.at(-1)}`;
};

/** "Every day", "Mon–Fri" or "Mon–Wed, Fri" from ISO weekdays, Monday 1. */
export const formatWeekdays = (days: number[]): string => {
  if (days.length === 7) return "Every day";

  const picked = new Set(days);
  // A run starts on a day whose day before isn't picked.
  const starts = WEEKDAYS_SHOWN.filter((day) => {
    const before = days.find((other) => dayAfter(other) === day);
    return picked.has(day) && before === undefined;
  });
  const runs = starts.map((start) => runFrom(start, picked));

  return runs.map(formatRun).join(", ");
};

/** Two ends of a span, joined by a dash. */
export const formatRange = (from: string, to: string): string => {
  return `${from} ${RANGE_DASH} ${to}`;
};

const fromStored = (time: string): DateTime => {
  return DateTime.fromFormat(time, "HH:mm", { zone: "utc" });
};

/** "1:30 PM" from "13:30". */
export const formatTime = (time: string): string => {
  return fromStored(time).toFormat(TIME_FORMAT);
};

/** "1:30 – 2:30 PM" or "11:30 AM – 1:30 PM", only the start with no end. */
export const formatTimeRange = (time: string, end: string): string => {
  if (end === "") return formatTime(time);

  // AM or PM said once, unless the end is in the other half or the next day.
  const sharesHalf = time < end && time < "12:00" === end < "12:00";
  const from = sharesHalf
    ? fromStored(time).toFormat("h:mm")
    : formatTime(time);

  return formatRange(from, formatTime(end));
};

/** "1 PM" from the hour 13. */
export const formatHourLabel = (hour: number): string => {
  return DateTime.utc(2026, 6, 1, hour).toFormat("h a");
};

/** "30 min", "2 h" or "2 h 30 min" from a length in minutes. */
export const formatLength = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

/** "Mon" from an ISO weekday. */
export const formatIsoWeekday = (day: number): string => {
  // June 2026 starts on a Monday, so the day of the month is the weekday.
  return DateTime.utc(2026, 6, day).toFormat(SHORT_WEEKDAY_FORMAT);
};

/** "13:30", as a time is stored, from the minutes gone of a day. */
export const clockTimeAt = (minutes: number): string => {
  return DateTime.utc(2026, 6, 1).plus({ minutes }).toFormat("HH:mm");
};

/** "Thursday 24 December 2026" */
export const formatFullDay = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(FULL_DAY_FORMAT);
};

/** "09:05", as a time is stored, in the viewer's zone from epoch ms. */
export const clockTimeOf = (millis: number): string => {
  return DateTime.fromMillis(millis).toFormat("HH:mm");
};

/** "Week of 21 to 27 December 2026" from its Sunday, a second month or year spelled out. */
export const formatWeekTitle = (weekStart: string): string => {
  const first = DateTime.fromISO(weekStart, { zone: "utc" });
  const last = first.plus({ days: 6 });

  let from = first.toFormat("d");
  if (first.year !== last.year) from = first.toFormat("d LLLL yyyy");
  else if (first.month !== last.month) from = first.toFormat("d LLLL");

  return `Week of ${from} to ${last.toFormat("d LLLL yyyy")}`;
};

/** "Week of 20 Dec" from a week's Sunday, with the year when it isn't `today`'s. */
export const formatWeekOf = (weekStart: string, today: string): string => {
  const first = DateTime.fromISO(weekStart, { zone: "utc" });
  const year = weekStart.slice(0, 4) === today.slice(0, 4) ? "" : " yyyy";

  return `Week of ${first.toFormat(`d LLL${year}`)}`;
};

/** "Mon 28" from a `YYYY-MM-DD` date: a day whose month is clear from the screen. */
export const formatDayOfMonth = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(
    DAY_OF_MONTH_FORMAT,
  );
};

/** "Dec 27" from a timestamp, with the year when it isn't `today`'s. */
export const formatChangedDay = (
  isoTimestamp: string,
  today: string,
): string => {
  const day = DateTime.fromISO(isoTimestamp);
  const isThisYear = day.year === Number(today.slice(0, 4));
  const year = isThisYear ? "" : ", yyyy";

  return day.toFormat(`${CHANGED_DAY_FORMAT}${year}`);
};

/** "Thu 24 Dec" from a `YYYY-MM-DD` date, with the year when it isn't `today`'s. */
export const formatHeaderDay = (isoDate: string, today: string): string => {
  const day = DateTime.fromISO(isoDate, { zone: "utc" });
  const year = isoDate.slice(0, 4) === today.slice(0, 4) ? "" : " yyyy";

  return day.toFormat(`${HEADER_DAY_FORMAT}${year}`);
};

/** "1:30" from a length in milliseconds. */
export const formatClipLength = (durationMs: number): string => {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${minutes}:${seconds}`;
};

/** "19 Jul, 15:05 · 1:30" in the viewer's zone: when a recording was made, how long it is. */
export const formatRecordingLabel = (
  isoTimestamp: string,
  durationMs: number,
): string => {
  const when = DateTime.fromISO(isoTimestamp).toFormat(RECORDING_TIME_FORMAT);

  return `${when} · ${formatClipLength(durationMs)}`;
};

/** "Photo · 19 Jul, 15:05" in the viewer's zone: when a photo was picked. */
export const formatPhotoLabel = (isoTimestamp: string): string => {
  const when = DateTime.fromISO(isoTimestamp).toFormat(RECORDING_TIME_FORMAT);

  return `Photo · ${when}`;
};

/** "2026-07-19-voice-note-1505" in the viewer's zone: a downloaded recording's name. */
export const formatVoiceNoteName = (isoTimestamp: string): string => {
  return DateTime.fromISO(isoTimestamp).toFormat(VOICE_NOTE_NAME_FORMAT);
};
