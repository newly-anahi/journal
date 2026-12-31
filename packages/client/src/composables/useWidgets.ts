import { DateTime } from "luxon";
import { computed, onScopeDispose, watch } from "vue";

import { shownTick } from "../drafts";
import { saveWidgetCopy, widgetsAvailable } from "../shell";
import { widgetCopy } from "../widgetCopy";
import { onAppReturn } from "./useAppReturn";
import { useCalendarItems } from "./useCalendarItems";
import { habitTicks, useHabits } from "./useHabits";
import { heldOn } from "./useHeld";
import { useNow } from "./useNow";

/**
 * Keeps the home screen widgets' copy in step with the lists, until the calling
 * scope ends. Nothing is written until all four are in.
 */
export function trackWidgets() {
  if (!widgetsAvailable) return;

  const { notifications, journal, settled, error, retry } = useCalendarItems();
  const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
  const now = useNow();

  // A tick shows before the server answers, one that failed doesn't.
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
      settled.value && error.value === null && habitsLoaded.value;
    if (!isLoaded) return null;

    const { date, minutes } = now.value;
    const at = DateTime.fromISO(date).set({
      hour: Math.floor(minutes / 60),
      minute: minutes % 60,
    });
    const lists = {
      ...journal.value,
      habits: shownHabits(date),
      notifications: notifications.value,
    };

    return widgetCopy(lists, heldOn(date), at);
  });

  const write = () => {
    if (copy.value === null) return;

    // The widgets keep the last one. The next change tries again.
    saveWidgetCopy(JSON.stringify(copy.value)).catch(() => {});
  };
  watch(() => JSON.stringify(copy.value), write, { immediate: true });

  // Writes unchanged too: it redraws, with a calendar just allowed.
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") write();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  onScopeDispose(() => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  const loadHabitsIfMissing = async () => {
    if (!habitsLoaded.value) await loadHabits();
  };
  // `useCalendarItems` asks for the others as it starts.
  loadHabitsIfMissing().catch(() => {});
  onAppReturn(async () => {
    await Promise.allSettled([retry(), loadHabitsIfMissing()]);
  });
}
