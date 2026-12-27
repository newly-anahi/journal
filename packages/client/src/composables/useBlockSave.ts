import { DateTime } from "luxon";

import type { SaveBlockBody } from "../api";
import { useBlocks } from "./useBlocks";
import { useNotifications } from "./useNotifications";

/** A block of one day, or a notification on that day's weekday. */
export type Repeats = "once" | "weekly";

/**
 * Saves one form's blocked time under `id`, as either kind. Switching kinds
 * after a failed save deletes what that one may have stored, before saving.
 */
export function useBlockSave(id: string) {
  const { createNotification, removeNotification } = useNotifications();
  const { saveBlock, removeBlock } = useBlocks();
  // The kind last sent.
  let sent: Repeats | null = null;

  return async (repeats: Repeats, body: SaveBlockBody): Promise<void> => {
    if (sent !== null && sent !== repeats) {
      await (sent === "once" ? removeBlock(id) : removeNotification(id));
    }
    sent = repeats;
    if (repeats === "once") return saveBlock(id, body);

    const { name, block_date, time, minutes, notifies } = body;
    const { weekday } = DateTime.fromISO(block_date, { zone: "utc" });

    return createNotification(id, {
      name,
      time,
      minutes,
      notifies,
      days: [weekday],
      todos: false,
      habitIds: [],
    });
  };
}
