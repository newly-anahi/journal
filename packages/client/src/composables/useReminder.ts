import { usePersistedRef } from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import { messageOf } from "../errors";
import {
  cancelReminder,
  notificationsAllowed,
  requestNotifications,
  scheduleReminder,
} from "../shell";

const DEFAULT_TIME = "23:00";
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type Switch = "on" | "off";

const isSwitch = (value: string): value is Switch => {
  return value === "on" || value === "off";
};

const isTime = (value: string): value is string => {
  return TIME_PATTERN.test(value);
};

// Module-level singleton, kept on this device only.
const storedSwitch = usePersistedRef<Switch>("reminder", "off", isSwitch);
const storedTime = usePersistedRef("reminderTime", DEFAULT_TIME, isTime);

const enabled = computed({
  get: () => storedSwitch.value === "on",
  set: (on) => {
    storedSwitch.value = on ? "on" : "off";
  },
});

// A cleared time input is "": the last valid time stays.
const time = computed({
  get: () => storedTime.value,
  set: (value) => {
    if (isTime(value)) storedTime.value = value;
  },
});

// The reminder was turned off because Android doesn't allow notifications.
const blocked = ref(false);
const error = ref<string | null>(null);

/** Schedules or cancels, to match the settings as they are when it runs. */
const apply = async (allow: () => Promise<boolean>) => {
  error.value = null;
  if (!enabled.value) return cancelReminder();

  const allowed = await allow();
  blocked.value = !allowed;
  if (!allowed) {
    enabled.value = false;
    return;
  }

  const [hour, minute] = time.value.split(":").map(Number);
  await scheduleReminder(hour!, minute!);
};

// One at a time, so of two quick changes the last one is what stays scheduled.
let queue = Promise.resolve();
const sync = (allow: () => Promise<boolean>) => {
  queue = queue
    .then(() => apply(allow))
    .catch((e) => {
      error.value = messageOf(e);
    });
};

watch([enabled, time], () => sync(requestNotifications));

/** Schedules again, as a force stop drops alarms. Never prompts. */
export function restoreReminder() {
  sync(notificationsAllowed);
}

export function useReminder() {
  return { enabled, time, blocked, error };
}
