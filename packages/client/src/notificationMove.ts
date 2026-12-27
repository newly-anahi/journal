// The list the phone kept in `localStorage`, moved into the journal once.
// Until every one is there it is the only copy.
import { api } from "./api";
import { isStoredNotifications, readNotifications } from "./notifications";

const KEY = "notifications";

// Written back before anything is sent, so a second try makes no second one.
const giveUuids = (stored: string): string => {
  const list = JSON.parse(stored) as Array<{ uuid?: string }>;
  const numbered = list.map((item) => ({
    ...item,
    uuid: item.uuid ?? crypto.randomUUID(),
  }));

  return JSON.stringify(numbered);
};

/**
 * Sends the phone's list, then removes it. Rejects with the list still kept. One
 * that can't be read stays too, and resolves.
 */
export const movePhoneList = async (
  loadHabitIds: () => Promise<Set<string>>,
): Promise<void> => {
  const stored = localStorage.getItem(KEY);
  if (stored === null) return;
  if (!isStoredNotifications(stored)) {
    console.warn("The phone's notification list can't be read: left as it is");
    return;
  }

  const numbered = giveUuids(stored);
  const list = readNotifications(numbered).sort((a, b) => a.id - b.id);
  if (list.length > 0) {
    localStorage.setItem(KEY, numbered);
    const habitIds = await loadHabitIds();

    // One at a time, so their numbers keep the old order.
    for (const notification of list) {
      const { uuid, time, days, on, name, minutes, todos } = notification;
      const held = notification.habitIds.filter((id) => habitIds.has(id));
      await api.notification.create(uuid!, {
        name,
        time,
        days,
        minutes,
        todos,
        notifies: on,
        habitIds: held,
      });
    }
  }

  localStorage.removeItem(KEY);
};
