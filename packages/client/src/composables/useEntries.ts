import { ref } from "vue";

import { api, type Entry, type UpdateEntryBody } from "../api";
import { createDrafts } from "../drafts";
import { messageOf } from "../errors";
import { createReload } from "../reload";

// Module-level singleton: every reader shares one entries list.
// The list holds saved entries only; typed text waits in `entryDrafts`.
const entries = ref<Entry[]>([]);
const loaded = ref(false);
const loadError = ref<string | null>(null);

// The server's order is created_at, so a backfilled day would land on top;
// the list reads by day, newest first (entry_date is YYYY-MM-DD).
function sortByDateDesc(list: Entry[]): Entry[] {
  return [...list].sort((a, b) => b.entry_date.localeCompare(a.entry_date));
}

// One entry that fails to decrypt fails the whole load: skipping it would show
// a journal with entries silently missing.
async function loadEntries() {
  loadError.value = null;

  try {
    entries.value = sortByDateDesc(await api.entry.list());
    loaded.value = true;
  } catch (e) {
    loadError.value = messageOf(e);
  }
}

const refreshEntries = createReload(entries, async () =>
  sortByDateDesc(await api.entry.list()),
);

async function reloadEntries() {
  if (loaded.value) await refreshEntries();
  else await loadEntries();
}

/** Puts the entry in the list, replacing the one with its id; the list never holds an id twice. */
function upsertEntry(entry: Entry) {
  const others = entries.value.filter((e) => e.id !== entry.id);
  entries.value = sortByDateDesc([...others, entry]);
}

/** The listed entry for a `YYYY-MM-DD` date, `undefined` when the day has none. */
function findEntry(date: string): Entry | undefined {
  return entries.value.find((e) => e.entry_date === date);
}

/** Creates the entry for a `YYYY-MM-DD` date and lists it. */
async function createEntry(date: string): Promise<Entry> {
  // The server returns the existing entry for a taken date, so a stale list
  // or a double call still ends with the one entry.
  const entry = await api.entry.create({ entry_date: date });
  upsertEntry(entry);
  return entry;
}

/** Saves the entry, then puts what the server stored in the list. A failed save leaves the list as it was. */
async function updateEntry(id: string, body: UpdateEntryBody) {
  const saved = await api.entry.update(id, body);
  upsertEntry(saved);
}

/** Each entry's typed name, date and body until the server has them, by entry id. */
export const entryDrafts = createDrafts(updateEntry);

async function removeEntry(id: string) {
  await api.entry.remove(id);
  entryDrafts.discard(id);
  entries.value = entries.value.filter((e) => e.id !== id);
}

export function useEntries() {
  return {
    entries,
    loaded,
    loadError,
    loadEntries,
    reloadEntries,
    upsertEntry,
    findEntry,
    createEntry,
    removeEntry,
  };
}
