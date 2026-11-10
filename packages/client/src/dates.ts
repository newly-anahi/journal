import { DateTime } from "luxon";

// Every date format the UI shows, in one place.
const DISPLAY_DATE_FORMAT = "MMMM d, yyyy";
const SIDEBAR_DATE_FORMAT = "MMM d, yyyy";
const RECORDING_TIME_FORMAT = "MMM d, h:mm a";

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

/** "Jul 19, 3:05 PM" in the viewer's zone from a timestamp: a recording's time. */
export const formatRecordingTime = (isoTimestamp: string): string => {
  return DateTime.fromISO(isoTimestamp).toFormat(RECORDING_TIME_FORMAT);
};
