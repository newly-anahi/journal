import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import {
  planEvents,
  planListed,
  planNameAlone,
  planTasks,
} from "../notificationPlan";
import {
  type JournalNotification,
  type NotificationFields,
  withHabit,
  withSaved,
} from "../notifications";
import { createFirstLoad, createReload } from "../reload";
import {
  exactAlarmsAllowed,
  notificationsAllowed,
  notificationsRefused,
  openExactAlarmSetting,
  openNotificationSettings,
  reminderAvailable,
  requestNotifications,
  scheduleNotifications,
} from "../shell";
import { onAppReturn } from "./useAppReturn";
import { useEvents } from "./useEvents";
import { useHabits } from "./useHabits";
import { useTasks } from "./useTasks";

type Change =
  | Partial<NotificationFields>
  | ((current: JournalNotification) => Partial<NotificationFields>);

// Module-level singleton: every screen shares one list.
const notifications = ref<JournalNotification[]>([]);
// Until then nothing on the phone is scheduled or cancelled.
const loaded = ref(false);

// Android doesn't allow notifications.
const refused = ref(false);
// Android doesn't allow exact alarms, so notifications can arrive late.
const inexact = ref(false);
const actionError = ref<string | null>(null);

const { tasks, loaded: tasksLoaded, loadTasks } = useTasks();
const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
const { events, loaded: eventsLoaded, loadEvents } = useEvents();

// Whether anything is set to ring.
const anyOn = () => {
  const now = DateTime.now();
  const own = [
    ...planEvents(events.value, habits.value, now),
    ...planTasks(tasks.value, now),
  ];

  return notifications.value.some((n) => n.notifies) || own.length > 0;
};

const checkPermission = async (ask: boolean): Promise<boolean> => {
  const allowed = await (ask ? requestNotifications() : notificationsAllowed());
  // One left on was allowed once, however Android words it now.
  refused.value = !allowed && (anyOn() || (await notificationsRefused()));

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

const planAll = () => {
  const list = notifications.value;
  const now = DateTime.now();

  return [
    ...planNameAlone(list, habits.value),
    ...planListed(list, tasks.value, habits.value, now),
    ...planEvents(events.value, habits.value, now),
    ...planTasks(tasks.value, now),
  ];
};

// Makes the phone's alarms match the lists.
const writer = oneAtATime(async () => {
  const allowed = await checkPermission(false);
  inexact.value = !(await exactAlarmsAllowed());

  // Before what it plans from loads, what's scheduled stays.
  if (!loaded.value || !habitsLoaded.value) return;
  // Only the todos say which have a time.
  if (!eventsLoaded.value || !tasksLoaded.value) return;

  await scheduleNotifications(allowed ? planAll() : []);
});

const error = computed(() => actionError.value ?? writer.error.value);

// ============= Loading =============

const firstLoad = createFirstLoad(notifications, () => api.notification.list());

const fetchNotifications = async () => {
  await firstLoad();
  loaded.value = true;
};

// One load at a time, so a slower one can't put an old list back.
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
};

// Rejects when a list doesn't load.
const refresh = async () => {
  // From memory first: Android's settings and the date may have changed.
  writer.run();
  await Promise.all([
    reloadNotifications(),
    tasksLoaded.value ? undefined : loadTasks(),
    habitsLoaded.value ? undefined : loadHabits(),
    eventsLoaded.value ? undefined : loadEvents(),
  ]);
};

/** Keeps the phone's notifications in step, until the calling scope ends. */
export function trackNotifications() {
  if (!reminderAvailable) return;

  const sources = [
    notifications,
    loaded,
    tasks,
    tasksLoaded,
    habits,
    habitsLoaded,
    events,
    eventsLoaded,
  ];
  watch(sources, () => writer.run(), { deep: true });
  onAppReturn(refresh);
  // What's scheduled stays when they don't load.
  refresh().catch(() => {});
}

// ============= Editing =============

// Asks Android if `ask`, then writes: Android may have just answered.
const writeAsking = async (ask: boolean) => {
  // A browser has no alarms to write.
  if (!reminderAvailable) return;

  if (ask) {
    try {
      await checkPermission(true);
    } catch (e) {
      actionError.value = messageOf(e);
    }
  }
  writer.run();
};

// For a ring just turned on outside this list, like an event's.
const askToRing = () => writeAsking(true);

// Takes a list the server already has. The watcher brings the phone in step.
const apply = async (next: JournalNotification[]) => {
  const before = notifications.value;
  const turnsOn = next.some(
    (n) => n.notifies && !before.some((old) => old.id === n.id && old.notifies),
  );

  notifications.value = next;
  actionError.value = null;

  // Once refused, only turning one on asks Android again.
  await writeAsking(anyOn() && (turnsOn || !refused.value));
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

/** A function gets the notification as it is when the write's turn comes. */
function updateNotification(id: string, change: Change) {
  return writes(id, async () => {
    let changes = change;
    if (typeof changes === "function") {
      const current = notifications.value.find((n) => n.id === id);
      // Deleted meanwhile: its screen says so.
      if (current === undefined) return;

      changes = changes(current);
    }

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

async function allowExactAlarms() {
  try {
    await openExactAlarmSetting();
    writer.run();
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
    refused,
    inexact,
    error,
    removeNotification,
    setHabitNotifications,
    askToRing,
    allowExactAlarms,
    openSettings,
  };
}
