import { watch } from "vue";

import type { Entry } from "./api";
import { entryDrafts, lastRemoved, useEntries } from "./composables/useEntries";
import { formatDisplayDate } from "./dates";
import { createDrafts } from "./drafts";

const { findEntry, ensureEntry } = useEntries();

// A page without a name has its date for one.
const rename = (entry: Entry, typed: string): void => {
  const isBlank = typed.trim() === "";
  const name = isBlank ? formatDisplayDate(entry.entry_date) : typed;

  entryDrafts.schedule(entry.id, { ...entryDrafts.get(entry.id), name });
};

/** Names typed for days whose page isn't made yet, by date. */
export const newNameDrafts = createDrafts<string>(async (date) => {
  const entry = await ensureEntry(date);
  // Erased while the page was made.
  const typed = newNameDrafts.get(date);
  if (typed === undefined) return;

  // The page takes it over: from here it's a rename like any other.
  newNameDrafts.discard(date);
  rename(entry, typed);
  entryDrafts.flush(entry.id);
});

export const typeDayName = (date: string, typed: string): void => {
  const entry = findEntry(date);
  if (entry && newNameDrafts.get(date) === undefined) {
    return rename(entry, typed);
  }
  // Nothing should make an empty page.
  if (!entry && typed.trim() === "") return newNameDrafts.discard(date);

  newNameDrafts.schedule(date, typed);
};

/** What the day's name box shows, "" for a day without a name. */
export const shownDayName = (date: string): string => {
  const entry = findEntry(date);
  const renamed = entry && entryDrafts.get(entry.id)?.name;
  const name = newNameDrafts.get(date) ?? renamed ?? entry?.name ?? "";

  return name === formatDisplayDate(date) ? "" : name;
};

watch(
  lastRemoved,
  (entry) => {
    if (entry) newNameDrafts.discard(entry.entry_date);
  },
  { flush: "sync" },
);
