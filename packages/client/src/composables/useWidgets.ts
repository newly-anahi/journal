import { DateTime } from "luxon";
import { computed, onScopeDispose, watch } from "vue";

import { shownTick } from "../drafts";
import { saveWidgetCopy, widgetsAvailable } from "../shell";
import { widgetCopy } from "../widgetCopy";
import { onAppReturn } from "./useAppReturn";
import { useEvents } from "./useEvents";
import { habitTicks, useHabits } from "./useHabits";
import { heldOn } from "./useHeld";
import { useNotifications } from "./useNotifications";
import { useNow } from "./useNow";
import { taskChanges, useTasks } from "./useTasks";

/**
 * Keeps the home screen widgets' copy in step with the lists, until the calling
 * scope ends. Nothing is written until all four are in.
 */
export function trackWidgets() {
  if (!widgetsAvailable) return;

  const { tasks, loaded: tasksLoaded, loadTasks, latestTask } = useTasks();
  const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
  const { events, loaded: eventsLoaded, loadEvents } = useEvents();
  const {
    notifications,
    loaded: notificationsLoaded,
    loadNotifications,
  } = useNotifications();
  const now = useNow();

  // A tick shows before the server answers, one that failed doesn't.
  const shownTasks = () =>
    tasks.value.map((task) =>
      taskChanges.errorOf(task.id) === null ? latestTask(task) : task,
    );
  const shownHabits = (today: string) =>
    habits.value.map((habit) => {
      const stored = habit.done_dates.includes(today);
      const done = shownTick(habitTicks, `${habit.id}/${today}`, stored);
      const others = habit.done_dates.filter((day) => day !== today);

      return { ...habit, done_dates: done ? [...others, today] : others };
    });

  // Null while a list is missing: a good copy stays.
  const copy = computed(() => {
    const isLoaded =
      tasksLoaded.value &&
      habitsLoaded.value &&
      eventsLoaded.value &&
      notificationsLoaded.value;
    if (!isLoaded) return null;

    const { date, minutes } = now.value;
    const at = DateTime.fromISO(date).set({
      hour: Math.floor(minutes / 60),
      minute: minutes % 60,
    });
    const lists = {
      tasks: shownTasks(),
      habits: shownHabits(date),
      events: events.value,
      notifications: notifications.value,
    };

    return widgetCopy(lists, heldOn(date), at);
  });

  const write = () => {
    if (copy.value === null) return;

    const made = DateTime.now().toMillis();
    // The widgets keep the last one. The next change tries again.
    saveWidgetCopy(JSON.stringify({ made, ...copy.value })).catch(() => {});
  };
  watch(() => JSON.stringify(copy.value), write, { immediate: true });

  // As the app is left.
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") write();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  onScopeDispose(() => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  const loadMissing = async () => {
    await Promise.allSettled([
      tasksLoaded.value ? undefined : loadTasks(),
      habitsLoaded.value ? undefined : loadHabits(),
      eventsLoaded.value ? undefined : loadEvents(),
      notificationsLoaded.value ? undefined : loadNotifications(),
    ]);
  };
  onAppReturn(loadMissing);
  loadMissing();
}
