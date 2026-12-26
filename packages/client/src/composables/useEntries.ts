import { ref, shallowRef } from "vue";

import { api, type Entry, type UpdateEntryBody } from "../api";
import { formatDisplayDate } from "../dates";
import { createDrafts, shownTick } from "../drafts";
import { isGone, messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import { createReload } from "../reload";

// Module-level singleton: every reader shares one entries list.
// The list holds saved entries only; typed text waits in `entryDrafts`.
const entries = ref<Entry[]>([]);
const loaded = ref(false);
const loadError = ref<string | null>(null);
/** The latest entry deleted here, for what's still typed for its day. */
export const lastRemoved = shallowRef<Entry>();

// The server's order is created_at, so a backfilled day would land on top;
// the list reads by day, newest first (entry_date is YYYY-MM-DD).
function sortByDateDesc(list: Entry[]): Entry[] {
  return [...list].sort((a, b) => b.entry_date.localeCompare(a.entry_date));
}

// The load running now, if one is.
let loading: Promise<void> | undefined;

// One entry that fails to decrypt fails the whole load: skipping it would show
// a journal with entries silently missing.
async function fetchEntries() {
  try {
    entries.value = sortByDateDesc(await api.entry.list());
    loaded.value = true;
    loadError.value = null;
  } catch (e) {
    loadError.value = messageOf(e);
  }
}

async function loadEntries() {
  loading = fetchEntries();
  await loading;
  loading = undefined;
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

/** Whether the page holds anything: an answer, a recording, a body or a name. */
export const isWritten = (entry: Entry): boolean => {
  return (
    entry.has_answer_or_recording ||
    (entry.body ?? "").trim() !== "" ||
    entry.name !== formatDisplayDate(entry.entry_date)
  );
};

/** Marks a listed entry as holding an answer or a recording, as just stored. */
export const markAnswered = (id: string): void => {
  const entry = entries.value.find((e) => e.id === id);
  if (entry) upsertEntry({ ...entry, has_answer_or_recording: true });
};

/** Creates the entry for a `YYYY-MM-DD` date and lists it. */
async function createEntry(date: string): Promise<Entry> {
  // The server returns the existing entry for a taken date, so a stale list
  // or a double call still ends with the one entry.
  const entry = await api.entry.create({ entry_date: date });
  upsertEntry(entry);
  return entry;
}

// The entry creations running, by date.
const creating = new Map<string, Promise<Entry>>();

/** The entry for a `YYYY-MM-DD` date, created when the day has none. Calls at once share one request. */
async function ensureEntry(date: string): Promise<Entry> {
  // Until the list has loaded once, a day missing from it may have an entry.
  if (!loaded.value) await (loading ?? loadEntries());
  if (!loaded.value) throw new Error(loadError.value ?? "Entries not loaded");

  const listed = findEntry(date);
  if (listed) return listed;

  const running = creating.get(date);
  if (running) return running;

  const created = createEntry(date).finally(() => creating.delete(date));
  creating.set(date, created);
  return created;
}

/** Saves the entry, then puts what the server stored in the list. A failed save leaves the list as it was. */
async function updateEntry(id: string, body: UpdateEntryBody) {
  const saved = await api.entry.update(id, body);
  upsertEntry(saved);
}

export type EntryChange = UpdateEntryBody;

const entryWrites = createKeyedQueue();

/**
 * Saves the fields in `change` of a listed entry. One entry's writes take turns,
 * so the list ends with what was stored last.
 */
function patchEntry(id: string, change: EntryChange) {
  return entryWrites(id, async () => {
    if (!entries.value.some((e) => e.id === id)) {
      throw new Error("This page was deleted");
    }

    await updateEntry(id, change);
  });
}

/** Each entry's typed name, date and body until the server has them, by entry id. */
export const entryDrafts = createDrafts<EntryChange>(patchEntry);

/** Each day's mark until the server has it, by date. A mark makes the page. */
export const favoriteTicks = createDrafts<boolean>(async (date, favorite) => {
  // Unmarking makes no page.
  if (!favorite && !findEntry(date)) return;

  const entry = await ensureEntry(date);
  try {
    await patchEntry(entry.id, { favorite });
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the mark is dropped.
    await refreshEntries();
  }
}, "changes");

/** Whether the day is marked, one on its way included, a failed one not. */
export const isFavorite = (date: string): boolean => {
  const stored = findEntry(date)?.favorite ?? false;

  return shownTick(favoriteTicks, date, stored);
};

/** Marks or unmarks the day, shown at once. */
export const toggleFavorite = (date: string): Promise<void> => {
  favoriteTicks.schedule(date, !isFavorite(date));
  return favoriteTicks.flush(date);
};

async function removeEntry(id: string) {
  await api.entry.remove(id);
  entryDrafts.discard(id);
  const removed = entries.value.find((e) => e.id === id);
  if (removed) favoriteTicks.discard(removed.entry_date);
  lastRemoved.value = removed;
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
    ensureEntry,
    patchEntry,
    removeEntry,
  };
}
