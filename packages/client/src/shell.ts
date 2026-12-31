import {
  Capacitor,
  type PermissionState,
  registerPlugin,
} from "@capacitor/core";
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from "@capacitor/local-notifications";
import { DateTime } from "luxon";

import { createKeyedQueue } from "./keyedQueue";
import { isListedId } from "./notificationPlan";
import { isNewTap } from "./notificationTap";

// The only file that talks to the Android shell and its plugins.
declare global {
  interface Window {
    /** What the shell asks on Back. False = nothing left to go back from. */
    journalBack?: () => boolean;
  }
}

type SaveFileOptions = { filename: string; mimeType: string; base64: string };

type JournalShellPlugin = {
  connectTailscale(): Promise<void>;
  openTailscale(): Promise<void>;
  saveFile(options: SaveFileOptions): Promise<void>;
  keepScreenOn(options: { on: boolean }): Promise<void>;
  matchSystemBars(options: { dark: boolean }): Promise<void>;
};

type NotificationSettingsPlugin = { open(): Promise<void> };

type OpenEventPlugin = {
  open(options: { id: number; begin: number; end: number }): Promise<void>;
};

/**
 * One occurrence in the phone's calendar store. `title`, `place` and
 * `description` are someone else's text.
 */
export type CalendarEvent = {
  /** The event's: a repeating one's occurrences share it. */
  id: number;
  title: string | null;
  place: string | null;
  description: string | null;
  calendar: string | null;
  /** "#RRGGBB" */
  color: string | null;
  declined: boolean;
} & (
  | { allDay: false; start: number; end: number }
  // `YYYY-MM-DD`, the end on the day after its last.
  | { allDay: true; start: string; end: string }
);

export type DeviceCalendar = {
  name: string | null;
  accountType: string | null;
  visible: boolean;
  synced: boolean;
};

type CalendarEventsPlugin = {
  checkPermissions(): Promise<{ calendar: PermissionState }>;
  requestPermissions(): Promise<{ calendar: PermissionState }>;
  events(options: {
    from: number;
    to: number;
  }): Promise<{ events: CalendarEvent[] }>;
  calendars(): Promise<{ calendars: DeviceCalendar[] }>;
  openSettings(): Promise<void>;
};

type WidgetsPlugin = {
  save(options: { copy: string }): Promise<void>;
  remove(): Promise<void>;
  addListener(event: "tap", handler: (tap: unknown) => void): Promise<unknown>;
};

const journalShell = registerPlugin<JournalShellPlugin>("JournalShell");
const notificationSettings = registerPlugin<NotificationSettingsPlugin>(
  "NotificationSettings",
);
const calendarEvents = registerPlugin<CalendarEventsPlugin>("CalendarEvents");
const openEvent = registerPlugin<OpenEventPlugin>("OpenEvent");
const widgets = registerPlugin<WidgetsPlugin>("Widgets");

export const inShell = Capacitor.isNativePlatform();

// An APK installed earlier lacks the plugin. The plugin's web fallback counts
// as available too, hence the shell check.
export const reminderAvailable =
  inShell && Capacitor.isPluginAvailable("LocalNotifications");

export const notificationSettingsAvailable =
  inShell && Capacitor.isPluginAvailable("NotificationSettings");

export const calendarEventsAvailable =
  inShell && Capacitor.isPluginAvailable("CalendarEvents");

export const openEventAvailable =
  inShell && Capacitor.isPluginAvailable("OpenEvent");

export const widgetsAvailable =
  inShell && Capacitor.isPluginAvailable("Widgets");

const REMINDER_CHANNEL_ID = "reminders";
// Android's IMPORTANCE_HIGH: pops up on screen.
const HIGH_IMPORTANCE = 4;

const toBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const dataUrl = String(reader.result);
      // Not the first comma: a mime type's codecs list can hold one.
      const marker = ";base64,";
      const start = dataUrl.indexOf(marker) + marker.length;
      resolve(dataUrl.slice(start));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

export const connectTailscale = (): Promise<void> => {
  return journalShell.connectTailscale();
};

export const openTailscale = (): Promise<void> => {
  return journalShell.openTailscale();
};

/** Android's "Save as" screen. Resolves too when the user backs out of it. */
export const saveFile = async (filename: string, blob: Blob): Promise<void> => {
  const base64 = await toBase64(blob);

  await journalShell.saveFile({ filename, mimeType: blob.type, base64 });
};

/** Android's notification settings for this app. Rejects when the phone has no such screen. */
export const openNotificationSettings = (): Promise<void> => {
  return notificationSettings.open();
};

/** "denied" is refused for good: Android shows no prompt. */
export const calendarPermission = async (): Promise<PermissionState> => {
  const { calendar } = await calendarEvents.checkPermissions();

  return calendar;
};

/** Shows Android's prompt if it still can. */
export const requestCalendarPermission = async (): Promise<void> => {
  await calendarEvents.requestPermissions();
};

/** Every occurrence overlapping the range, epoch ms. Rejects when unread. */
export const readCalendarEvents = async (
  from: number,
  to: number,
): Promise<CalendarEvent[]> => {
  const { events } = await calendarEvents.events({ from, to });

  return events;
};

/** Every calendar on the phone, hidden ones too. Rejects when unread. */
export const readCalendars = async (): Promise<DeviceCalendar[]> => {
  const { calendars } = await calendarEvents.calendars();

  return calendars;
};

/** This app's page in Android's settings, which leads to its permissions. */
export const openAppSettings = (): Promise<void> => {
  return calendarEvents.openSettings();
};

/** This occurrence in the phone's calendar app. Rejects when it has none. */
export const openCalendarEvent = (event: CalendarEvent): Promise<void> => {
  const { id, start, end } = event;
  // An all-day one's days are stored as UTC midnights.
  const toMillis = (at: number | string): number => {
    if (typeof at === "number") return at;

    return DateTime.fromISO(at, { zone: "utc" }).toMillis();
  };

  return openEvent.open({ id, begin: toMillis(start), end: toMillis(end) });
};

export const keepScreenOn = async (on: boolean): Promise<void> => {
  // An app installed earlier lacks it.
  await journalShell.keepScreenOn({ on }).catch(() => {});
};

/** The status and navigation bars' icons, readable over a `theme` page. */
export const matchSystemBars = async (
  theme: "light" | "dark",
): Promise<void> => {
  if (!inShell) return;

  // An app installed earlier lacks it.
  const dark = theme === "dark";
  await journalShell.matchSystemBars({ dark }).catch(() => {});
};

export const notificationsAllowed = async (): Promise<boolean> => {
  const { display } = await LocalNotifications.checkPermissions();

  return display === "granted";
};

/** Shows Android's prompt if it still can, and returns whether notifications are allowed. */
export const requestNotifications = async (): Promise<boolean> => {
  const { display } = await LocalNotifications.requestPermissions();

  return display === "granted";
};

/** False too while Android was never asked. */
export const notificationsRefused = async (): Promise<boolean> => {
  const { display } = await LocalNotifications.checkPermissions();

  // "prompt-with-rationale" is Android 13's answer after one refusal.
  return display === "denied" || display === "prompt-with-rationale";
};

export const exactAlarmsAllowed = async (): Promise<boolean> => {
  const { exact_alarm } =
    await LocalNotifications.checkExactNotificationSetting();

  return exact_alarm === "granted";
};

/** Opens Android's "Alarms & reminders" setting. Resolves on return from it. */
export const openExactAlarmSetting = async (): Promise<void> => {
  await LocalNotifications.changeExactNotificationSetting();
};

// Undefined where the channel can't be made: the plugin's default one is used.
// Android drops a notification sent to a channel that doesn't exist.
const createReminderChannel = async (): Promise<string | undefined> => {
  try {
    await LocalNotifications.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: "Reminders",
      importance: HIGH_IMPORTANCE,
      vibration: true,
    });
    return REMINDER_CHANNEL_ID;
  } catch {
    return undefined;
  }
};

// ============= Writing notifications =============

// Cancels the scheduled ones `isStale` picks. One showing stays in the shade.
const cancelWhere = async (isStale: (id: number) => boolean): Promise<void> => {
  const { notifications: pending } = await LocalNotifications.getPending();

  const stale = pending.filter((n) => isStale(n.id));
  // The plugin rejects an empty list.
  if (stale.length === 0) return;

  await LocalNotifications.cancel({
    notifications: stale.map(({ id }) => ({ id })),
  });
};

// Without `extra`: adding it would clear one that's showing.
const toScheduleKey = (notification: LocalNotificationSchema): string => {
  const { title, schedule, isExactNotification } = notification;
  const { weekday, hour, minute } = schedule?.on ?? {};

  return JSON.stringify([title, weekday, hour, minute, isExactNotification]);
};

const showingIds = async (): Promise<Set<number>> => {
  const delivered = await LocalNotifications.getDeliveredNotifications();

  return new Set(delivered.notifications.map((n) => n.id));
};

// Scheduling an id clears its notification from the shade, so one that is
// showing and already scheduled the same way is left alone.
const withoutUnchangedShowing = async (
  wanted: LocalNotificationSchema[],
): Promise<LocalNotificationSchema[]> => {
  const showing = await showingIds();
  // Leaves out cancelled ones that are still showing, unlike getPending.
  const scheduled = await LocalNotifications.getAll({ state: "SCHEDULED" });

  return wanted.filter((next) => {
    const current = scheduled.notifications.find((n) => n.id === next.id);
    const isUnchanged =
      current !== undefined && toScheduleKey(current) === toScheduleKey(next);

    return !(showing.has(next.id) && isUnchanged);
  });
};

const schedulePlanned = async (
  planned: LocalNotificationSchema[],
): Promise<void> => {
  if (planned.length === 0) return;

  const channelId = await createReminderChannel();
  // Asking for an exact alarm without the permission opens a settings screen.
  const isExactNotification = await exactAlarmsAllowed();
  const wanted = planned.map((n) => ({
    ...n,
    channelId,
    isExactNotification,
  }));

  const notifications = await withoutUnchangedShowing(wanted);
  if (notifications.length === 0) return;

  await LocalNotifications.schedule({ notifications });
};

const replaceScheduled = async (
  planned: LocalNotificationSchema[],
): Promise<void> => {
  await schedulePlanned(planned);

  // Last: a cut leaves one ringing twice, never one missing.
  const plannedIds = new Set(planned.map((n) => n.id));
  await cancelWhere((id) => !plannedIds.has(id));
};

// One write at a time, so one still going can't land after a clear.
const inOrder = createKeyedQueue();
const queued = (write: () => Promise<void>): Promise<void> => {
  return inOrder("notifications", write);
};

// A page load allows writing again.
let closed = false;

/**
 * Makes the phone's scheduled notifications exactly these, until `hideListed`.
 * They fire with the server unreachable and after a reboot.
 */
export const scheduleNotifications = (
  planned: LocalNotificationSchema[],
): Promise<void> => {
  return queued(async () => {
    if (closed) return;

    await replaceScheduled(planned);
  });
};

const removeListed = async (): Promise<void> => {
  await cancelWhere(isListedId);

  const delivered = await LocalNotifications.getDeliveredNotifications();
  const showing = delivered.notifications.filter((n) => isListedId(n.id));
  if (showing.length === 0) return;

  await LocalNotifications.removeDeliveredNotifications({
    notifications: showing,
  });
};

/**
 * Takes what lists todos or habits off the phone, showing ones too, and writes
 * nothing again until the page loads. Never rejects: it mustn't stop a lock.
 */
export const hideListed = async (): Promise<void> => {
  if (!reminderAvailable) return;

  closed = true;
  await queued(removeListed).catch(() => {});
};

// ============= Home screen widgets =============

// A page load allows writing again.
let widgetsClosed = false;

/** What the widgets show from now on, until `removeWidgetCopy`. */
export const saveWidgetCopy = (copy: string): Promise<void> => {
  return inOrder("widgets", async () => {
    if (widgetsClosed) return;

    await widgets.save({ copy });
  });
};

/**
 * Takes names off the widgets, which then say the journal is locked, until the
 * next write. Never rejects.
 */
export const clearWidgetCopy = async (): Promise<void> => {
  if (!widgetsAvailable) return;

  await inOrder("widgets", () => widgets.remove()).catch(() => {});
};

/**
 * As `clearWidgetCopy`, and writes nothing again until the page loads. Never
 * rejects: it mustn't stop a lock.
 */
export const removeWidgetCopy = (): Promise<void> => {
  widgetsClosed = true;

  return clearWidgetCopy();
};

/** Passes on each tap on a widget, the one that started the app included. */
export const onWidgetTap = async (
  handler: (tap: unknown) => void,
): Promise<void> => {
  await widgets.addListener("tap", handler);
};

/** Passes on each new tap's `extra`, one that started the app included. */
export const onReminderTap = async (
  handler: (extra: unknown) => void,
): Promise<void> => {
  await LocalNotifications.addListener(
    "localNotificationActionPerformed",
    ({ notification }) => {
      if (isNewTap(notification, localStorage)) handler(notification?.extra);
    },
  );
};
