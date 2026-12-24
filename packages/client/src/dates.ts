import { DateTime } from "luxon";

// Every date format the UI shows, in one place.
const DISPLAY_DATE_FORMAT = "MMMM d, yyyy";
const SIDEBAR_DATE_FORMAT = "MMM d, yyyy";
const WEEKDAY_FORMAT = "cccc";
const RECORDING_TIME_FORMAT = "MMM d, h:mm a";
const VOICE_NOTE_NAME_FORMAT = "yyyy-MM-dd-'voice-note'-HHmm";

/** "July 19, 2026" from a `YYYY-MM-DD` date: an entry's default name and the export. */
export const formatDisplayDate = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(
    DISPLAY_DATE_FORMAT,
  );
};

/** "Jul 19, 2026" from a `YYYY-MM-DD` date: the sidebar's date labels. */
export const formatSidebarDate = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(
    SIDEBAR_DATE_FORMAT,
  );
};

/** "Sunday" from a `YYYY-MM-DD` date: a habit's done days, read aloud. */
export const formatWeekday = (isoDate: string): string => {
  return DateTime.fromISO(isoDate, { zone: "utc" }).toFormat(WEEKDAY_FORMAT);
};

/** "Jul 19, 3:05 PM" in the viewer's zone from a timestamp: a recording's time. */
export const formatRecordingTime = (isoTimestamp: string): string => {
  return DateTime.fromISO(isoTimestamp).toFormat(RECORDING_TIME_FORMAT);
};

/** "2026-07-19-voice-note-1505" in the viewer's zone: a downloaded recording's name. */
export const formatVoiceNoteName = (isoTimestamp: string): string => {
  return DateTime.fromISO(isoTimestamp).toFormat(VOICE_NOTE_NAME_FORMAT);
};
