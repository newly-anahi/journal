import { inShell, insertWeeklyEvent } from "./shell";

const GOOGLE_CALENDAR_URL = "https://calendar.google.com/calendar/render";

/** Opens a new weekly calendar event named `title`: Google Calendar in a new tab, or the calendar app in the Android app. */
export const blockTime = async (title: string): Promise<void> => {
  // The app's WebView has no tabs.
  if (inShell) {
    await insertWeeklyEvent(title);
    return;
  }

  const url = new URL(GOOGLE_CALENDAR_URL);
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", title);
  url.searchParams.set("recur", "RRULE:FREQ=WEEKLY");

  window.open(url, "_blank", "noopener");
};
