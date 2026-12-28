import type { Habit, JournalEvent, Task } from "./api";
import { dayTodos } from "./dayTodos";
import { eventStartsOn } from "./journalEvents";
import {
  type JournalNotification,
  listsThings,
  notifiedHabits,
} from "./notifications";

/** What an alarm carries to say what rang. Never a name or any text. */
export type Rang =
  | { kind: "event"; id: string; day: string }
  | { kind: "todo"; id: string }
  | { kind: "notification"; id: string };

/** What Today brings into view. */
export type TodayRow = { section: "todos" | "habits" } | { todoId: string };

/** Where the calendar goes: a day, and the event to open, unless it's gone. */
export type CalendarSpot = { day: string; event: JournalEvent | null };

export type TapPlace =
  | { screen: "today"; row: TodayRow | null }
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

const toToday = (row: TodayRow | null): TapPlace => {
  return { screen: "today", row };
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
    const rows = dayTodos(lists.tasks, today, today);
    const isListed = rows.some((row) => row.task.id === rang.id);

    return toToday(isListed ? { todoId: rang.id } : null);
  }

  return toToday(notificationRow(rang.id, lists));
};
