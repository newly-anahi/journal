import { Capacitor, registerPlugin } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

// The only file that talks to the Android shell and its plugins.
type SaveFileOptions = { filename: string; mimeType: string; base64: string };

type JournalShellPlugin = {
  connectTailscale(): Promise<void>;
  openTailscale(): Promise<void>;
  saveFile(options: SaveFileOptions): Promise<void>;
  blockTime(options: { title: string }): Promise<void>;
};

const journalShell = registerPlugin<JournalShellPlugin>("JournalShell");

export const inShell = Capacitor.isNativePlatform();

// An APK installed earlier lacks the plugin. The plugin's web fallback counts
// as available too, hence the shell check.
export const reminderAvailable =
  inShell && Capacitor.isPluginAvailable("LocalNotifications");

// Scheduling under the same id replaces the reminder.
const REMINDER_ID = 1;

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

export const notificationsAllowed = async (): Promise<boolean> => {
  const { display } = await LocalNotifications.checkPermissions();

  return display === "granted";
};

/** Shows Android's prompt if it still can, and returns whether notifications are allowed. */
export const requestNotifications = async (): Promise<boolean> => {
  const { display } = await LocalNotifications.requestPermissions();

  return display === "granted";
};

/** Repeats daily at this local time, with the server unreachable too. */
export const scheduleReminder = async (
  hour: number,
  minute: number,
): Promise<void> => {
  // Asking for an exact alarm without the permission opens a settings screen.
  const { exact_alarm } =
    await LocalNotifications.checkExactNotificationSetting();

  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER_ID,
        // Shows on the lock screen: nothing private.
        title: "Time to journal",
        body: "",
        isExactNotification: exact_alarm === "granted",
        schedule: { on: { hour, minute, second: 0 }, allowWhileIdle: true },
      },
    ],
  });
};

export const cancelReminder = (): Promise<void> => {
  return LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
};

export const onReminderTap = async (handler: () => void): Promise<void> => {
  await LocalNotifications.addListener(
    "localNotificationActionPerformed",
    handler,
  );
};
