import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from "@capacitor/local-notifications";

import { createKeyedQueue } from "./keyedQueue";
import { type Reminder, toNotifications } from "./reminders";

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
  blockTime(options: { title: string }): Promise<void>;
  keepScreenOn(options: { on: boolean }): Promise<void>;
  matchSystemBars(options: { dark: boolean }): Promise<void>;
};

type NotificationSettingsPlugin = { open(): Promise<void> };

const journalShell = registerPlugin<JournalShellPlugin>("JournalShell");
const notificationSettings = registerPlugin<NotificationSettingsPlugin>(
  "NotificationSettings",
);

export const inShell = Capacitor.isNativePlatform();

// An APK installed earlier lacks the plugin. The plugin's web fallback counts
// as available too, hence the shell check.
export const reminderAvailable =
  inShell && Capacitor.isPluginAvailable("LocalNotifications");

export const notificationSettingsAvailable =
  inShell && Capacitor.isPluginAvailable("NotificationSettings");

// The morning list's notification ids go up to this, the reminders' start above it.
const MORNING_MAX_ID = 10;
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

/** The calendar app's new weekly event. Rejects when the phone has no calendar app. */
export const insertWeeklyEvent = (title: string): Promise<void> => {
  return journalShell.blockTime({ title });
};

/** Android's notification settings for this app. Rejects when the phone has no such screen. */
export const openNotificationSettings = (): Promise<void> => {
  return notificationSettings.open();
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

const isMorningId = (id: number): boolean => {
  return id <= MORNING_MAX_ID;
};

// Cancels the pending ones among `isOwn` that aren't in `wanted`.
const cancelAllBut = async (
  wanted: LocalNotificationSchema[],
  isOwn: (id: number) => boolean,
): Promise<void> => {
  const { notifications: pending } = await LocalNotifications.getPending();
  const wantedIds = new Set(wanted.map((n) => n.id));

  const stale = pending.filter((n) => isOwn(n.id) && !wantedIds.has(n.id));
  // The plugin rejects an empty list.
  if (stale.length === 0) return;

  await LocalNotifications.cancel({
    notifications: stale.map(({ id }) => ({ id })),
  });
};

// Scheduling an id clears its notification from the shade, so one that is
// showing and already scheduled the same way is left alone.
const withoutShowing = async (
  wanted: LocalNotificationSchema[],
): Promise<LocalNotificationSchema[]> => {
  const delivered = await LocalNotifications.getDeliveredNotifications();
  // Leaves out cancelled ones that are still showing, unlike getPending.
  const scheduled = await LocalNotifications.getAll({ state: "SCHEDULED" });

  const showingIds = new Set(delivered.notifications.map((n) => n.id));

  return wanted.filter((next) => {
    const current = scheduled.notifications.find((n) => n.id === next.id);
    const isUnchanged =
      current !== undefined && toScheduleKey(current) === toScheduleKey(next);

    return !(showingIds.has(next.id) && isUnchanged);
  });
};

const toScheduleKey = (notification: LocalNotificationSchema): string => {
  const { title, schedule, isExactNotification } = notification;
  const { weekday, hour, minute } = schedule?.on ?? {};

  return JSON.stringify([title, weekday, hour, minute, isExactNotification]);
};

/**
 * Makes the phone's scheduled reminders exactly this list.
 * Fires with the server unreachable and after a reboot.
 */
export const scheduleReminders = async (
  reminders: Reminder[],
): Promise<void> => {
  const planned = toNotifications(reminders);
  await cancelAllBut(planned, (id) => !isMorningId(id));
  if (planned.length === 0) return;

  const channelId = await createReminderChannel();
  // Asking for an exact alarm without the permission opens a settings screen.
  const isExactNotification = await exactAlarmsAllowed();
  const wanted = planned.map((n) => ({
    ...n,
    channelId,
    isExactNotification,
  }));

  const notifications = await withoutShowing(wanted);
  if (notifications.length === 0) return;

  await LocalNotifications.schedule({ notifications });
};

// One at a time, so a list still being written can't land after a clear.
const morningInOrder = createKeyedQueue();
// A page load opens the list again.
let morningClosed = false;

const writeMorningList = async (
  planned: LocalNotificationSchema[],
): Promise<void> => {
  if (morningClosed) return;

  await cancelAllBut(planned, isMorningId);
  if (planned.length === 0) return;

  const channelId = await createReminderChannel();
  const isExactNotification = await exactAlarmsAllowed();
  const notifications = planned.map((n) => ({
    ...n,
    channelId,
    isExactNotification,
  }));

  await LocalNotifications.schedule({ notifications });
};

/** Makes the phone's scheduled morning list exactly these. */
export const scheduleMorningList = (
  notifications: LocalNotificationSchema[],
): Promise<void> => {
  return morningInOrder("morning", () => writeMorningList(notifications));
};

const removeMorningList = async (): Promise<void> => {
  await cancelAllBut([], isMorningId);

  const delivered = await LocalNotifications.getDeliveredNotifications();
  const showing = delivered.notifications.filter((n) => isMorningId(n.id));
  if (showing.length === 0) return;

  await LocalNotifications.removeDeliveredNotifications({
    notifications: showing,
  });
};

/**
 * Takes the morning list off the phone, the showing one too, and writes none
 * again until the page loads. Never rejects: it mustn't stop a lock.
 */
export const clearMorningList = async (): Promise<void> => {
  if (!reminderAvailable) return;

  morningClosed = true;
  await morningInOrder("morning", removeMorningList).catch(() => {});
};

export const onReminderTap = async (handler: () => void): Promise<void> => {
  await LocalNotifications.addListener(
    "localNotificationActionPerformed",
    handler,
  );
};
