import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import { movePhoneList } from "../notificationMove";
import { planListed, planNameAlone } from "../notificationPlan";
import {
  type JournalNotification,
  type NotificationFields,
  withHabit,
  withoutHabit,
  withSaved,
} from "../notifications";
import { createReload } from "../reload";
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
  scheduleNameAlone,
} from "../shell";
import { onAppReturn } from "./useAppReturn";
import { useHabits } from "./useHabits";
import { useTasks } from "./useTasks";

// Module-level singleton: every screen shares one list.
const notifications = ref<JournalNotification[]>([]);
// Until then nothing on the phone is scheduled or cancelled.
const loaded = ref(false);
const anyOn = computed(() => notifications.value.some((n) => n.notifies));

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

const nameAlone = oneAtATime(async () => {
  const allowed = await checkPermission(false);
  inexact.value = !(await exactAlarmsAllowed());
  // Before the list loads, what's scheduled stays.
  if (!loaded.value) return;

  const planned = allowed ? planNameAlone(notifications.value) : [];
  await scheduleNameAlone(planned);
});

const listed = oneAtATime(async () => {
  // Before all three load, what's scheduled stays.
  if (!loaded.value || !tasksLoaded.value || !habitsLoaded.value) return;

  const allowed = await notificationsAllowed();
  const now = DateTime.now();
  const planned = allowed
    ? planListed(notifications.value, tasks.value, habits.value, now)
    : [];
  await scheduleListed(planned);
});

const error = computed(
  () => actionError.value ?? nameAlone.error.value ?? listed.error.value,
);

/** Schedules the name-alone ones again, as the list and Android have them now. */
export const rewriteNameAlone = () => {
  return nameAlone.run();
};

const rewrite = () => {
  nameAlone.run();
  listed.run();
};

// ============= Loading =============

const habitIds = async (): Promise<Set<string>> => {
  if (!habitsLoaded.value) await loadHabits();

  return new Set(habits.value.map((habit) => habit.id));
};

const fetchNotifications = async () => {
  // A browser stored none.
  if (reminderAvailable) await movePhoneList(habitIds);
  notifications.value = await api.notification.list();
  loaded.value = true;
  rewrite();
};

// One load at a time: a second would move the phone's list alongside.
let loading: Promise<void> | undefined;

const loadNotifications = (): Promise<void> => {
  loading ??= fetchNotifications().finally(() => (loading = undefined));

  return loading;
};

const refreshNotifications = createReload(notifications, () =>
  api.notification.list(),
);

const reloadNotifications = async () => {
  if (!loaded.value) return loadNotifications();

  await refreshNotifications();
  rewrite();
};

// Rejects when a list doesn't load.
const refresh = async () => {
  try {
    await Promise.all([
      reloadNotifications(),
      tasksLoaded.value ? undefined : loadTasks(),
      habitsLoaded.value ? undefined : loadHabits(),
    ]);
  } finally {
    // From the lists in memory: a server that's down still gets a plan.
    await listed.run();
  }
};

/** Keeps the phone's notifications in step, until the calling scope ends. */
export function trackNotifications() {
  if (!reminderAvailable) return;

  const sources = [tasks, tasksLoaded, habits, habitsLoaded];
  watch(sources, () => listed.run(), { deep: true });
  onAppReturn(refresh);
  // What's scheduled stays when they don't load.
  refresh().catch(() => {});
}

// ============= Editing =============

// Brings the phone in step with a list the server already has.
const apply = async (next: JournalNotification[]) => {
  const before = notifications.value;
  if (JSON.stringify(next) === JSON.stringify(before)) return;

  const kept = new Set(next.map((n) => JSON.stringify(n)));
  const changed = before.filter((n) => !kept.has(JSON.stringify(n)));
  const turnsOn = next.some(
    (n) => n.notifies && !before.some((old) => old.id === n.id && old.notifies),
  );

  notifications.value = next;
  actionError.value = null;
  // At once: the next write may have to wait for the lists to load.
  for (const { number } of changed) {
    clearListed(number).catch((e) => (actionError.value = messageOf(e)));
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

// Writes to one notification, or one habit's, go in order.
const writes = createKeyedQueue();

// Each rejects when the server doesn't take it, and then nothing changes.
// None waits for Android: its prompt would hold the dialog open.
function createNotification(id: string, fields: NotificationFields) {
  return writes(id, async () => {
    const saved = await api.notification.create(id, fields);
    void apply(withSaved(notifications.value, saved));
  });
}

function updateNotification(id: string, changes: Partial<NotificationFields>) {
  return writes(id, async () => {
    const saved = await api.notification.update(id, changes);
    void apply(withSaved(notifications.value, saved));
  });
}

function removeNotification(id: string) {
  return writes(id, async () => {
    await api.notification.remove(id);
    void apply(notifications.value.filter((n) => n.id !== id));
  });
}

function setHabitNotifications(habitId: string, chosen: string[]) {
  return writes(`habit/${habitId}`, async () => {
    await api.notification.setForHabit(habitId, chosen);
    void apply(withHabit(notifications.value, habitId, chosen));
  });
}

/** After a habit is deleted: the server has dropped it already. */
function removeHabitFromNotifications(habitId: string) {
  return apply(withoutHabit(notifications.value, habitId));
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
    loaded,
    loadNotifications,
    createNotification,
    updateNotification,
    blocked,
    inexact,
    error,
    removeNotification,
    setHabitNotifications,
    removeHabitFromNotifications,
    allowExactAlarms,
    openSettings,
  };
}
