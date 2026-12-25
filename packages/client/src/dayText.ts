import { watch } from "vue";

import { lastRemoved, useEntries } from "./composables/useEntries";
import type { RecordingStrip } from "./composables/useRecordings";
import { createDrafts, type Drafts } from "./drafts";

const { findEntry, ensureEntry, updateEntry } = useEntries();

// Dates typed on while no entry was listed: the server may have text for them.
const startedEmpty = new Set<string>();

/**
 * Each day's typed diary until the server has it, by date. A day's box shows
 * this, else the entry's text. Write through `typeDayText`.
 */
export const dayDrafts: Drafts<string> = createDrafts(async (date) => {
  const entry = await ensureEntry(date);
  // Erased while the entry was being made.
  const text = dayDrafts.get(date);
  if (text === undefined) return;

  const stored = entry.body ?? "";
  if (startedEmpty.delete(date) && stored.trim() !== "") {
    // The scheduled save sends the two together.
    dayDrafts.schedule(date, `${stored}\n\n${text}`);
    return;
  }

  await updateEntry(entry.id, {
    entry_date: entry.entry_date,
    name: entry.name,
    body: text,
  });
});

const forgetDay = (date: string): void => {
  dayDrafts.discard(date);
  startedEmpty.delete(date);
};

export const typeDayText = (date: string, text: string): void => {
  if (!findEntry(date)) {
    // Nothing should make an empty entry.
    if (text.trim() === "") return forgetDay(date);
    startedEmpty.add(date);
  }

  dayDrafts.schedule(date, text);
};

watch(
  lastRemoved,
  (entry) => {
    if (entry) forgetDay(entry.entry_date);
  },
  { flush: "sync" },
);

/** The strip of a day's diary, entry or not. */
export const diaryStrip = (date: string): RecordingStrip => {
  return {
    target: `${date}/diary`,
    locate: async () => {
      const entry = await ensureEntry(date);
      return { entryId: entry.id, answerId: undefined };
    },
  };
};
