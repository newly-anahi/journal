import { watch } from "vue";

import { api, type Entry } from "./api";
import { lastRemoved, useEntries } from "./composables/useEntries";
import type { RecordingStrip } from "./composables/useRecordings";
import { createDrafts, type Drafts } from "./drafts";

const { findEntry, ensureEntry, updateEntry, upsertEntry } = useEntries();

// Dates typed into a box that showed no text, each with the text last sent.
const unseen = new Map<string, string | undefined>();

// The day's entry as the server has it now.
const readEntry = async (date: string): Promise<Entry | undefined> => {
  const listed = await api.entry.list();
  const entry = listed.find((e) => e.entry_date === date);
  if (entry) upsertEntry(entry);

  return entry;
};

/**
 * Each day's typed diary until the server has it, by date. A day's box shows
 * this, else the entry's text. Write through `typeDayText`.
 */
export const dayDrafts: Drafts<string> = createDrafts(async (date) => {
  let entry = await ensureEntry(date);
  if (unseen.has(date)) entry = (await readEntry(date)) ?? entry;
  // Erased while the entry was being made or read.
  const text = dayDrafts.get(date);
  if (text === undefined) return;

  // Text written elsewhere and never shown here stays, above what was typed.
  const stored = entry.body ?? "";
  if (unseen.has(date) && stored.trim() !== "" && stored !== unseen.get(date)) {
    if (text.trim() === "") return forgetDay(date);

    unseen.delete(date);
    // The scheduled save sends the two together.
    dayDrafts.schedule(date, `${stored}\n\n${text}`);
    return;
  }

  // A reply can be lost after the server stored the text.
  if (unseen.has(date)) unseen.set(date, text);
  await updateEntry(entry.id, {
    entry_date: entry.entry_date,
    name: entry.name,
    body: text,
  });
  unseen.delete(date);
});

const forgetDay = (date: string): void => {
  dayDrafts.discard(date);
  unseen.delete(date);
};

/** `shown` is the stored text the box had, if any. */
export const typeDayText = (
  date: string,
  text: string,
  shown?: string | null,
): void => {
  // Nothing should make an empty entry.
  if (text.trim() === "" && !findEntry(date)) return forgetDay(date);

  // With a draft, the box shows that and not the stored text.
  if (dayDrafts.get(date) === undefined) {
    if ((shown ?? "").trim() === "") unseen.set(date, undefined);
    else unseen.delete(date);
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
