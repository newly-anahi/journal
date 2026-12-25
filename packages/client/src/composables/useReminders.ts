import { usePersistedRef } from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import { messageOf } from "../errors";
import {
  DEFAULT_REMINDERS,
  isStoredReminders,
  type Reminder,
} from "../reminders";
import {
  exactAlarmsAllowed,
  notificationsAllowed,
  notificationsRefused,
  openExactAlarmSetting,
  openNotificationSettings,
  requestNotifications,
  scheduleReminders,
} from "../shell";

/** A reminder as edited: a new one has no id yet. */
export type ReminderDraft = Omit<Reminder, "id"> & { id?: number };

// Module-level singleton, kept on this device only.
const stored = usePersistedRef(
  "reminders",
  JSON.stringify(DEFAULT_REMINDERS),
  isStoredReminders,
);

const reminders = computed(() => JSON.parse(stored.value) as Reminder[]);
const anyOn = computed(() => reminders.value.some((reminder) => reminder.on));

// Android doesn't allow notifications.
const blocked = ref(false);
// Android doesn't allow exact alarms, so reminders can arrive late.
const inexact = ref(false);
const error = ref<string | null>(null);

const store = (list: Reminder[]) => {
  stored.value = JSON.stringify(list);
};

/**
 * Makes the phone's schedule match the list as it is when it runs. Refused,
 * it schedules nothing, and puts the reminders in `turnedOn` back off.
 */
const apply = async (
  allow: () => Promise<boolean>,
  turnedOn: number[] = [],
) => {
  error.value = null;

  if (anyOn.value) {
    const allowed = await allow();
    blocked.value = !allowed;
    if (!allowed) {
      // The change schedules again, which cancels what was there.
      if (turnedOn.length > 0) {
        const list = reminders.value.map((reminder) =>
          turnedOn.includes(reminder.id)
            ? { ...reminder, on: false }
            : reminder,
        );
        store(list);
      }
      return;
    }
  }

  inexact.value = !(await exactAlarmsAllowed());
  await scheduleReminders(reminders.value);
};

// One at a time, so of two quick changes the last one is what stays scheduled.
let queue = Promise.resolve();
const enqueue = (task: () => Promise<void>) => {
  queue = queue.then(task).catch((e) => {
    error.value = messageOf(e);
  });
};

watch(stored, (current, previous) => {
  const before = JSON.parse(previous) as Reminder[];
  const turnedOn = (JSON.parse(current) as Reminder[])
    .filter((r) => r.on && !before.some((old) => old.id === r.id && old.on))
    .map((r) => r.id);

  enqueue(() => {
    // Once refused, only turning one on asks Android again.
    const ask = turnedOn.length > 0 || !blocked.value;
    return apply(ask ? requestNotifications : notificationsAllowed, turnedOn);
  });
});

/** Schedules again, as a force stop drops alarms. Never prompts. */
export function restoreReminders() {
  enqueue(() => apply(notificationsAllowed));
}

/** Shows or clears the refusal as Android has it now, and schedules once allowed. */
export function recheckNotifications() {
  enqueue(async () => {
    if (await notificationsAllowed()) {
      blocked.value = false;
      await apply(notificationsAllowed);
      return;
    }

    // A reminder left on was allowed once, however Android words it now.
    blocked.value = anyOn.value || (await notificationsRefused());
  });
}

/** Schedules again if the exact alarm setting has changed. */
export function recheckExactAlarms() {
  enqueue(async () => {
    const isInexact = !(await exactAlarmsAllowed());
    if (isInexact === inexact.value) return;

    await apply(notificationsAllowed);
  });
}

async function allowExactAlarms() {
  try {
    await openExactAlarmSetting();
    recheckExactAlarms();
  } catch (e) {
    error.value = messageOf(e);
  }
}

async function openSettings() {
  try {
    await openNotificationSettings();
  } catch (e) {
    error.value = messageOf(e);
  }
}

function saveReminder(draft: ReminderDraft) {
  const list = reminders.value;
  const id = draft.id ?? Math.max(0, ...list.map((r) => r.id)) + 1;

  const saved = { ...draft, id };
  const isNew = draft.id === undefined;

  store(isNew ? [...list, saved] : list.map((r) => (r.id === id ? saved : r)));
}

function removeReminder(id: number) {
  store(reminders.value.filter((r) => r.id !== id));
}

export function useReminders() {
  return {
    reminders,
    anyOn,
    blocked,
    inexact,
    error,
    saveReminder,
    removeReminder,
    allowExactAlarms,
    openSettings,
  };
}
