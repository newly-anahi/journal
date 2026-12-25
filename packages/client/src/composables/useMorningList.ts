import { usePersistedRef } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import { messageOf } from "../errors";
import {
  DEFAULT_MORNING_SETTING,
  isStoredMorningSetting,
  toMorningNotifications,
  type MorningSetting,
} from "../morningList";
import {
  notificationSettingsAvailable,
  notificationsAllowed,
  reminderAvailable,
  requestNotifications,
  scheduleMorningList,
} from "../shell";
import { onAppReturn } from "./useAppReturn";
import { useTasks } from "./useTasks";

// An app without the settings button gets no list.
const available = reminderAvailable && notificationSettingsAvailable;

const DEFAULT_STORED = JSON.stringify(DEFAULT_MORNING_SETTING);

// Module-level singleton, kept on this device only. A browser stores nothing.
const stored = available
  ? usePersistedRef("morning-todos", DEFAULT_STORED, isStoredMorningSetting)
  : ref(DEFAULT_STORED);
const setting = computed(() => JSON.parse(stored.value) as MorningSetting);

// Android doesn't allow notifications.
const blocked = ref(false);
const error = ref<string | null>(null);

const { tasks, loaded, loadTasks } = useTasks();

const store = (next: MorningSetting) => {
  stored.value = JSON.stringify(next);
};

const write = async () => {
  const { on } = setting.value;
  const allowed = await notificationsAllowed();
  if (allowed) blocked.value = false;
  else if (on) blocked.value = true;

  // Before the todos load, what's scheduled stays.
  if (on && (!allowed || !loaded.value)) return;

  const now = DateTime.now();
  const planned = toMorningNotifications(tasks.value, setting.value, now);
  await scheduleMorningList(planned);
};

let writing = false;
let outdated = false;

// One at a time: a change during a write runs it once more after.
const rewrite = async () => {
  if (writing) {
    outdated = true;
    return;
  }
  writing = true;

  do {
    outdated = false;
    try {
      error.value = null;
      await write();
    } catch (e) {
      error.value = messageOf(e);
    }
  } while (outdated);

  writing = false;
};

// Rejects when the todos don't load.
const refresh = async () => {
  if (setting.value.on && !loaded.value) await loadTasks();
  await rewrite();
};

/** Keeps the phone's morning list in step with the todos, until the calling scope ends. */
export function trackMorningList() {
  if (!available) return;

  // What's scheduled stays when the todos don't load.
  const update = () => refresh().catch(() => {});

  watch([tasks, loaded, stored], update, { deep: true });
  onAppReturn(refresh);
  update();
}

async function setOn(on: boolean) {
  if (on) {
    try {
      blocked.value = !(await requestNotifications());
    } catch (e) {
      error.value = messageOf(e);
      return;
    }
    if (blocked.value) return;
  }

  store({ ...setting.value, on });
}

function setTime(time: string) {
  store({ ...setting.value, time });
}

export function useMorningList() {
  return { available, setting, blocked, error, setOn, setTime };
}
