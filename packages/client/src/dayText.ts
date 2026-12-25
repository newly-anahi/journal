import { watch } from "vue";

import { lastRemoved, useEntries } from "./composables/useEntries";
import type { RecordingStrip } from "./composables/useRecordings";
import { createTextDrafts, type TextDrafts } from "./textDrafts";

const { findEntry, ensureEntry, patchEntry, reloadEntries } = useEntries();

/**
 * Each day's typed diary until the server has it, by date. A day's box shows
 * this, else the entry's text. Write through `typeDayText`.
 */
export const dayDrafts: TextDrafts = createTextDrafts(
  async (date) => {
    // The laptop may have written, moved or deleted the day's page.
    await reloadEntries();
    // Erased, and no page left to erase: none is made.
    const typed = dayDrafts.get(date) ?? "";
    if (!findEntry(date) && typed.trim() === "") return undefined;

    const entry = await ensureEntry(date);
    return entry.body ?? "";
  },
  async (date, text) => {
    const entry = await ensureEntry(date);
    await patchEntry(entry.id, { body: text });
  },
);

/** `shown` is the stored text the box had, if any. */
export const typeDayText = (
  date: string,
  text: string,
  shown?: string | null,
): void => {
  // Nothing should make an empty entry.
  if (text.trim() === "" && !findEntry(date)) return dayDrafts.discard(date);

  dayDrafts.type(date, text, shown ?? "");
};

watch(
  lastRemoved,
  (entry) => {
    if (entry) dayDrafts.discard(entry.entry_date);
  },
  { flush: "sync" },
);

/** The strip of a day's diary, entry or not. */
export const diaryStrip = (date: string): RecordingStrip => {
  return {
    target: `${date}/diary`,
    place: { kind: "day", date },
    locate: async () => {
      const entry = await ensureEntry(date);
      return { entryId: entry.id, answerId: undefined };
    },
  };
};
