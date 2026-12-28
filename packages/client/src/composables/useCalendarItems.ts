import { computed } from "vue";

import type { Journal } from "../dayColumn";
import { shownTick } from "../drafts";
import { useEvents } from "./useEvents";
import { habitTicks, useHabits } from "./useHabits";
import { useLoad } from "./useLoad";
import { useNotifications } from "./useNotifications";
import { taskChanges, useTasks } from "./useTasks";

/**
 * What the calendar holds of the journal's, loaded if it wasn't, ticks still on
 * their way included. The error is null once all of it is in.
 */
export function useCalendarItems() {
  const {
    notifications,
    loaded: notificationsLoaded,
    loadNotifications,
  } = useNotifications();
  const { events, loaded: eventsLoaded, loadEvents } = useEvents();
  const { tasks, loaded: tasksLoaded, loadTasks, latestTask } = useTasks();
  const { habits, loaded: habitsLoaded, loadHabits } = useHabits();

  const { error: loadError, load } = useLoad();
  const loadMissing = async () => {
    await Promise.all([
      notificationsLoaded.value ? undefined : loadNotifications(),
      eventsLoaded.value ? undefined : loadEvents(),
      tasksLoaded.value ? undefined : loadTasks(),
      habitsLoaded.value ? undefined : loadHabits(),
    ]);
  };
  const retry = () => load(loadMissing);
  retry();

  const loaded = computed(
    () =>
      notificationsLoaded.value &&
      eventsLoaded.value &&
      tasksLoaded.value &&
      habitsLoaded.value,
  );
  // Loaded elsewhere meanwhile: the failure is old.
  const error = computed(() => (loaded.value ? null : loadError.value));
  // True once all are in, or one failed.
  const settled = computed(() => loaded.value || error.value !== null);

  // A change that failed shows as not made.
  const shownTasks = computed(() =>
    tasks.value.map((task) =>
      taskChanges.errorOf(task.id) === null ? latestTask(task) : task,
    ),
  );
  const shownHabits = computed(() => {
    const unsaved = habitTicks.keys().map((key) => key.split("/"));

    return habits.value.map((habit) => {
      const ticked = unsaved.flatMap(([id, date]) =>
        id === habit.id ? [date!] : [],
      );
      const all = [...new Set([...habit.done_dates, ...ticked])];
      const done_dates = all.filter((date) =>
        shownTick(
          habitTicks,
          `${habit.id}/${date}`,
          habit.done_dates.includes(date),
        ),
      );
      return { ...habit, done_dates };
    });
  });

  const journal = computed((): Journal => ({
    events: events.value,
    tasks: shownTasks.value,
    habits: shownHabits.value,
  }));

  return { notifications, journal, settled, error, retry };
}
