import { DateTime } from "luxon";

// Every date format the UI shows, in one place.
const DISPLAY_DATE_FORMAT = "MMMM d, yyyy";
const SHORT_WEEKDAY_FORMAT = "ccc";
const FULL_DAY_FORMAT = "cccc d LLLL yyyy";
/** ISO weekdays in the order shown, Sunday first. Stored ones stay ISO. */
export const WEEKDAYS_SHOWN = [7, 1, 2, 3, 4, 5, 6];
const HEADER_DAY_FORMAT = "ccc d LLL";
const DAY_OF_MONTH_FORMAT = "ccc d";
const RECORDING_TIME_FORMAT = "d LLL, HH:mm";
const VOICE_NOTE_NAME_FORMAT = "yyyy-MM-dd-'voice-note'-HHmm";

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

/** "Every day" or "Sun, Wed" from ISO weekdays, Monday 1. */
export const formatWeekdays = (days: number[]): string => {
  if (days.length === 7) return "Every day";

  const sorted = WEEKDAYS_SHOWN.filter((day) => days.includes(day));
  const names = sorted.map((day) => formatIsoWeekday(day));

  return names.join(", ");
};

/** "Mon" from an ISO weekday. */
export const formatIsoWeekday = (day: number): string => {
  // June 2026 starts on a Monday, so the day of the month is the weekday.
  return DateTime.utc(2026, 6, day).toFormat(SHORT_WEEKDAY_FORMAT);
};

/** "Thursday 24 December 2026" */
export const formatFullDay = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(FULL_DAY_FORMAT);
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

/** "20-26 Dec" from a week's Sunday. A second month, or a year that isn't `today`'s, is spelled out. */
export const formatWeekDays = (weekStart: string, today: string): string => {
  const first = DateTime.fromISO(weekStart, { zone: "utc" });
  const last = first.plus({ days: 6 });
  const thisYear = Number(today.slice(0, 4));

  let fromFormat = first.month === last.month ? "d" : "d LLL";
  if (first.year !== last.year) fromFormat = "d LLL yyyy";
  const toFormat = last.year === thisYear ? "d LLL" : "d LLL yyyy";

  return `${first.toFormat(fromFormat)}-${last.toFormat(toFormat)}`;
};

/** "Mon 28" from a `YYYY-MM-DD` date: a day whose month is clear from the screen. */
export const formatDayOfMonth = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(
    DAY_OF_MONTH_FORMAT,
  );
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
