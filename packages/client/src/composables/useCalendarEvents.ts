import type { PermissionState } from "@capacitor/core";
import { computed, ref, shallowRef } from "vue";

import {
  type DayRange,
  toPaddedMillis,
  withoutCopies,
} from "../calendarEvents";
import { messageOf } from "../errors";
import { onForget } from "../memory";
import {
  type CalendarEvent,
  calendarPermission,
  type DeviceCalendar,
  readCalendarEvents,
  readCalendars,
  requestCalendarPermission,
} from "../shell";
import { onAppReturn } from "./useAppReturn";

type Read = { events: CalendarEvent[]; calendars: DeviceCalendar[] };

// The last read of each range asked to be kept.
const keptReads = new Map<string, Read>();
onForget(() => keptReads.clear());

/**
 * The phone's calendar over the days `range` gives, held in memory only. Loads
 * at once and on each return to the app, until the calling scope ends.
 * With `isKept`, starts from the range's last read while it loads.
 */
export function useCalendarEvents(
  range: () => DayRange,
  { isKept = false } = {},
) {
  // Null until Android has said.
  const permission = ref<PermissionState | null>(null);
  // Only ever replaced whole: years of events, none wrapped.
  const events = shallowRef<CalendarEvent[]>([]);
  const calendars = shallowRef<DeviceCalendar[]>([]);
  // True once both lists were read.
  const loaded = ref(false);
  // Why the last load failed, until one works.
  const error = ref<string | null>(null);
  // A return during a load starts another: only the last one's answer counts.
  let latest = 0;
  // True once there's an answer: the events, a refusal or a failure.
  const settled = computed(() => {
    if (error.value !== null) return true;
    if (permission.value === null) return false;

    return permission.value !== "granted" || loaded.value;
  });

  const keyOf = ({ first, last }: DayRange) => `${first}/${last}`;
  const before = isKept ? keptReads.get(keyOf(range())) : undefined;
  if (before) {
    permission.value = "granted";
    events.value = before.events;
    calendars.value = before.calendars;
    loaded.value = true;
  }

  async function load() {
    const mine = ++latest;
    try {
      const state = await calendarPermission();
      if (mine !== latest) return;

      permission.value = state;
      if (state !== "granted") {
        events.value = [];
        calendars.value = [];
        keptReads.delete(keyOf(range()));
        loaded.value = false;
        error.value = null;
        return;
      }

      const { from, to } = toPaddedMillis(range());
      const readEvents = await readCalendarEvents(from, to);
      const readList = await readCalendars();
      if (mine !== latest) return;

      events.value = withoutCopies(readEvents, readList);
      calendars.value = readList;
      loaded.value = true;
      error.value = null;
      if (isKept) {
        const read = { events: events.value, calendars: readList };
        keptReads.set(keyOf(range()), read);
      }
    } catch (e) {
      if (mine === latest) error.value = messageOf(e);
    }
  }

  /** Asks Android, then loads. Rejects when Android can't be asked. */
  async function allow() {
    await requestCalendarPermission();
    await load();
  }

  load();
  onAppReturn(load);

  return {
    permission,
    events,
    calendars,
    loaded,
    settled,
    error,
    load,
    allow,
  };
}
