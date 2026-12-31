import { whenClear } from "@journal/ui-common";
import { DateTime } from "luxon";
import { shallowRef, watch } from "vue";
import { useRouter } from "vue-router";

import {
  type CalendarSpot,
  type Rang,
  readRang,
  readWidgetTap,
  type TapPlace,
  tapPlace,
  type TodayRow,
} from "../notificationTap";
import { useEvents } from "./useEvents";
import { useHabits } from "./useHabits";
import { useNotifications } from "./useNotifications";
import { useTasks } from "./useTasks";

// An alarm's says what rang, a widget's where to go.
type Tap = { rang: Rang | null } | { place: TapPlace };

// The tap not yet acted on. The last one wins.
const tapped = shallowRef<Tap | null>(null);
let tappedAt = 0;
// Each until its screen takes it.
const todayRow = shallowRef<TodayRow | null>(null);
const calendarSpot = shallowRef<CalendarSpot | null>(null);

const hold = (tap: Tap): void => {
  tapped.value = tap;
  tappedAt = Date.now();
  todayRow.value = null;
  calendarSpot.value = null;
};

/** Keeps a tapped alarm until the unlocked app can go there. */
export const holdTap = (extra: unknown): void => {
  hold({ rang: readRang(extra) });
};

/** Keeps a tap on a home screen widget, as `holdTap` does an alarm's. */
export const holdWidgetTap = (data: unknown): void => {
  const place = readWidgetTap(data, DateTime.now().toISODate());
  if (place !== null) hold({ place });
};

/** Whether an alarm or a widget was tapped after `time`, in milliseconds. */
export const isTappedSince = (time: number): boolean => {
  return tappedAt > time;
};

/** Goes where each tap leads, until the calling scope ends. */
export function trackTaps() {
  const router = useRouter();
  const { events, loaded: eventsLoaded, loadEvents } = useEvents();
  const { tasks, loaded: tasksLoaded, loadTasks } = useTasks();
  const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
  const {
    notifications,
    loaded: notificationsLoaded,
    loadNotifications,
  } = useNotifications();

  // The lists that say where this kind goes.
  const loadFor = (rang: Rang | null) => {
    switch (rang?.kind) {
      case "event":
        return [eventsLoaded.value ? undefined : loadEvents()];
      case "todo":
        return [tasksLoaded.value ? undefined : loadTasks()];
      case "notification":
        return [
          notificationsLoaded.value ? undefined : loadNotifications(),
          habitsLoaded.value ? undefined : loadHabits(),
        ];
      default:
        return [];
    }
  };

  const isOnDay = (day: string): boolean => {
    const { name, params } = router.currentRoute.value;
    return name === "phone-day" && params.date === day;
  };

  // With the new todo's form open on Today, a tap for one has nothing to add.
  const isAnswered = (tap: Tap): boolean => {
    if (!("place" in tap) || tap.place.screen !== "today") return false;
    const { row } = tap.place;
    if (row === null || !("quickAdd" in row) || row.quickAdd !== "todo") {
      return false;
    }
    if (!isOnDay(DateTime.now().toISODate())) return false;

    // By its title: a dialog stands outside the screen that opened it.
    const form = document.querySelector(
      '[role="dialog"][aria-label="New todo"]',
    );
    return form !== null;
  };

  // The day `todayRow` was asked of.
  let rowDay = "";

  const go = async (tap: Tap) => {
    // A later tap goes instead.
    if (tapped.value !== tap) return;
    tapped.value = null;

    const lists = {
      events: events.value,
      tasks: tasks.value,
      habits: habits.value,
      notifications: notifications.value,
    };
    const place =
      "place" in tap
        ? tap.place
        : tapPlace(tap.rang, lists, DateTime.now().toISODate());

    if (place.screen === "day") {
      await router.push({ name: "phone-day", params: { date: place.day } });
      return;
    }

    if (place.screen === "today") {
      await router.push({ name: "phone-home" });
      const today = DateTime.now().toISODate();
      // Another navigation may have won over this one.
      if (!isOnDay(today)) return;

      rowDay = today;
      todayRow.value = place.row;
      return;
    }

    const query = { day: place.spot.day };
    await router.push({ name: "phone-calendar", query });
    calendarSpot.value = place.spot;
  };

  // What a tap asked of Today is about now: leaving drops it.
  watch(
    () => router.currentRoute.value,
    () => {
      if (todayRow.value !== null && !isOnDay(rowDay)) todayRow.value = null;
    },
  );

  watch(
    tapped,
    async (tap) => {
      if (tap === null) return;
      if (isAnswered(tap)) {
        tapped.value = null;
        return;
      }

      // A list that fails finds nothing: the screen says why.
      await Promise.allSettled("rang" in tap ? loadFor(tap.rang) : []);
      // Something open keeps its screen until it's closed.
      whenClear(() => go(tap));
    },
    { immediate: true },
  );
}

/** Where the last tap leads, for the screen that shows it to take. */
export function useTappedPlace() {
  return { todayRow, calendarSpot };
}
