import { usePersistedRef } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import { messageOf } from "../errors";
import { planListed, planWords } from "../notificationPlan";
import {
  fromOldKeys,
  isStoredNotifications,
  type JournalNotification,
  type NotificationDraft,
  withHabit,
  withoutHabit,
  withSaved,
} from "../notifications";
import {
  clearListed,
  exactAlarmsAllowed,
  notificationsAllowed,
  notificationsRefused,
  openExactAlarmSetting,
  openNotificationSettings,
  reminderAvailable,
  requestNotifications,
  scheduleListed,
  scheduleWords,
} from "../shell";
import { onAppReturn } from "./useAppReturn";
import { useHabits } from "./useHabits";
import { useTasks } from "./useTasks";

const readStored = () => {
  const converted = fromOldKeys(
    localStorage.getItem("reminders"),
    localStorage.getItem("morning-todos"),
  );
  const value = usePersistedRef(
    "notifications",
    JSON.stringify(converted),
    isStoredNotifications,
  );
  // Only once the new key is written, so a dying app converts again.
  localStorage.removeItem("reminders");
  localStorage.removeItem("morning-todos");

  return value;
};

// Module-level singleton, kept on this device only. A browser stores nothing.
const stored = reminderAvailable ? readStored() : ref("[]");
const notifications = computed(
  () => JSON.parse(stored.value) as JournalNotification[],
);
const anyOn = computed(() => notifications.value.some((n) => n.on));

// Android doesn't allow notifications.
const blocked = ref(false);
// Android doesn't allow exact alarms, so notifications can arrive late.
const inexact = ref(false);
const actionError = ref<string | null>(null);

const { tasks, loaded: tasksLoaded, loadTasks } = useTasks();
const { habits, loaded: habitsLoaded, loadHabits } = useHabits();

const checkPermission = async (ask: boolean): Promise<boolean> => {
  const allowed = await (ask ? requestNotifications() : notificationsAllowed());
  // One left on was allowed once, however Android words it now.
  blocked.value = !allowed && (anyOn.value || (await notificationsRefused()));

  return allowed;
};

// One at a time: a change during a write runs it once more after.
const oneAtATime = (write: () => Promise<void>) => {
  const error = ref<string | null>(null);
  let writing = false;
  let outdated = false;

  const run = async () => {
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

  return { run, error };
};

const words = oneAtATime(async () => {
  const allowed = await checkPermission(false);
  inexact.value = !(await exactAlarmsAllowed());

  const planned = allowed ? planWords(notifications.value) : [];
  await scheduleWords(planned);
});

const listed = oneAtATime(async () => {
  // Before both load, what's scheduled stays.
  if (!tasksLoaded.value || !habitsLoaded.value) return;

  const allowed = await notificationsAllowed();
  const now = DateTime.now();
  const planned = allowed
    ? planListed(notifications.value, tasks.value, habits.value, now)
    : [];
  await scheduleListed(planned);
});

const error = computed(
  () => actionError.value ?? words.error.value ?? listed.error.value,
);

/** Schedules the words-alone ones again, as the list and Android have them now. */
export const rewriteWords = () => {
  return words.run();
};

const rewrite = () => {
  words.run();
  listed.run();
};

// Rejects when the todos or habits don't load.
const refresh = async () => {
  await Promise.all([
    tasksLoaded.value ? undefined : loadTasks(),
    habitsLoaded.value ? undefined : loadHabits(),
  ]);
  await listed.run();
};

/** Keeps the todo and habit notifications in step, until the calling scope ends. */
export function trackNotifications() {
  if (!reminderAvailable) return;

  const sources = [tasks, tasksLoaded, habits, habitsLoaded];
  watch(sources, () => listed.run(), { deep: true });
  onAppReturn(refresh);
  // What's scheduled stays when they don't load.
  refresh().catch(() => {});
}

// Every edit goes through here.
const change = async (next: JournalNotification[]) => {
  if (JSON.stringify(next) === stored.value) return;

  const before = notifications.value;
  const kept = new Set(next.map((n) => JSON.stringify(n)));
  const changed = before.filter((n) => !kept.has(JSON.stringify(n)));
  const turnsOn = next.some(
    (n) => n.on && !before.some((old) => old.id === n.id && old.on),
  );

  stored.value = JSON.stringify(next);
  actionError.value = null;
  // At once: the next write may have to wait for the lists to load.
  for (const { id } of changed) {
    clearListed(id).catch((e) => (actionError.value = messageOf(e)));
  }

  // Once refused, only turning one on asks Android again.
  if (anyOn.value && (turnsOn || !blocked.value)) {
    try {
      await checkPermission(true);
    } catch (e) {
      actionError.value = messageOf(e);
    }
  }
  rewrite();
};

function saveNotification(draft: NotificationDraft) {
  return change(withSaved(notifications.value, draft));
}

function removeNotification(id: number) {
  return change(notifications.value.filter((n) => n.id !== id));
}

function setHabitNotifications(
  habitId: string,
  chosen: number[],
  time: string | null,
) {
  return change(withHabit(notifications.value, habitId, chosen, time));
}

function removeHabitFromNotifications(habitId: string) {
  return change(withoutHabit(notifications.value, habitId));
}

async function allowExactAlarms() {
  try {
    await openExactAlarmSetting();
    rewrite();
  } catch (e) {
    actionError.value = messageOf(e);
  }
}

async function openSettings() {
  try {
    await openNotificationSettings();
  } catch (e) {
    actionError.value = messageOf(e);
  }
}

export function useNotifications() {
  return {
    notifications,
    blocked,
    inexact,
    error,
    saveNotification,
    removeNotification,
    setHabitNotifications,
    removeHabitFromNotifications,
    allowExactAlarms,
    openSettings,
  };
}
