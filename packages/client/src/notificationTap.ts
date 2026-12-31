import type { Habit, JournalEvent, Task } from "./api";
import { dayTodos } from "./dayTodos";
import { eventStartsOn } from "./journalEvents";
import {
  type JournalNotification,
  listsThings,
  notifiedHabits,
} from "./notifications";

// The one-off alarm tapped last, kept on the device.
const TAKEN_KEY = "journal-tapped-alarm";

/** What an alarm carries to say what rang. Never a name or any text. */
export type Rang =
  | { kind: "event"; id: string; day: string }
  | { kind: "todo"; id: string }
  | { kind: "notification"; id: string };

/** What Today brings into view. */
export type TodayRow =
  | { section: "todos" | "habits" }
  | { todoId: string }
  // A new todo's form, the diary's box, or its Record button, never started.
  | { quickAdd: "todo" | "diary" | "voice" };

/** Where the calendar goes: a day, and the event to open, unless it's gone. */
export type CalendarSpot = { day: string; event: JournalEvent | null };

export type TapPlace =
  | { screen: "today"; row: TodayRow | null }
  | { screen: "day"; day: string }
  | { screen: "calendar"; spot: CalendarSpot };

type Lists = {
  events: JournalEvent[];
  tasks: Task[];
  habits: Habit[];
  notifications: JournalNotification[];
};

/** What a tapped alarm carries. Null for one set before it carried any. */
export const readRang = (extra: unknown): Rang | null => {
  if (typeof extra !== "object" || extra === null) return null;

  const { kind, id, day } = extra as Record<string, unknown>;
  if (typeof id !== "string") return null;
  if (kind === "todo" || kind === "notification") return { kind, id };
  if (kind !== "event" || typeof day !== "string") return null;

  return { kind, id, day };
};

/**
 * Whether a tap is new. Android hands a one-off alarm's over again at each
 * start from the same intent, so the last one's id and time go in `store`.
 */
export const isNewTap = (
  tapped: { id: number; schedule?: { at?: Date | string } } | undefined,
  store: Pick<Storage, "getItem" | "setItem">,
): boolean => {
  // A weekly one has no time of its own, and only opens Today.
  const at = tapped?.schedule?.at;
  if (tapped === undefined || at === undefined) return true;

  const mark = `${tapped.id} ${String(at)}`;
  if (store.getItem(TAKEN_KEY) === mark) return false;

  store.setItem(TAKEN_KEY, mark);
  return true;
};

const toToday = (row: TodayRow | null): TapPlace => {
  return { screen: "today", row };
};

/** Where a tap on a home screen widget goes, null for one it can't read. */
export const readWidgetTap = (
  data: unknown,
  today: string,
): TapPlace | null => {
  if (typeof data !== "object" || data === null) return null;

  const { place, day } = data as Record<string, unknown>;
  if (place === "today") return toToday(null);
  if (place === "todos" || place === "habits") {
    return toToday({ section: place });
  }
  if (place === "new-todo") return toToday({ quickAdd: "todo" });
  if (place === "diary" || place === "voice") {
    return toToday({ quickAdd: place });
  }
  if (place !== "calendar") return null;

  const spot = { day: typeof day === "string" ? day : today, event: null };
  return { screen: "calendar", spot };
};

const notificationRow = (id: string, lists: Lists): TodayRow | null => {
  const notification = lists.notifications.find((n) => n.id === id);
  if (notification === undefined) return null;
  if (!listsThings(notification, lists.habits)) return null;

  const hasHabits = notifiedHabits(notification, lists.habits).length > 0;
  return { section: hasHabits ? "habits" : "todos" };
};

/** Where a tap goes, from what rang and what the journal now holds. */
export const tapPlace = (
  rang: Rang | null,
  lists: Lists,
  today: string,
): TapPlace => {
  if (rang === null) return toToday(null);

  if (rang.kind === "event") {
    const { id, day } = rang;
    const event = lists.events.find((e) => e.id === id);
    const isOn = event !== undefined && eventStartsOn(event, day);

    return { screen: "calendar", spot: { day, event: isOn ? event : null } };
  }

  if (rang.kind === "todo") {
    // Today may have no row for one planned later: its day has.
    const task = lists.tasks.find((t) => t.id === rang.id);
    const planned = task?.done_date === null ? task.planned_date : null;
    if (planned !== null && planned > today) {
      return { screen: "day", day: planned };
    }

    const rows = dayTodos(lists.tasks, today, today);
    const isListed = rows.some((row) => row.task.id === rang.id);

    return toToday(isListed ? { todoId: rang.id } : null);
  }

  return toToday(notificationRow(rang.id, lists));
};
