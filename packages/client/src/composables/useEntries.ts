import { ref, shallowRef } from "vue";

import { api, type Entry, type UpdateEntryBody } from "../api";
import { createDrafts } from "../drafts";
import { messageOf } from "../errors";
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
  loadError.value = null;

  try {
    entries.value = sortByDateDesc(await api.entry.list());
    loaded.value = true;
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

export type EntryChange = Partial<UpdateEntryBody>;

const entryWrites = createKeyedQueue();

// Entries whose move may or may not have reached the server.
const unconfirmed = new Set<string>();

/** Loads the entries after a move of `id` failed. Until a load works, its writes wait. */
async function confirmEntry(id: string) {
  entries.value = sortByDateDesc(await api.entry.list());
  unconfirmed.delete(id);
}

/**
 * Saves some of a listed entry's fields, keeping the rest as last stored. One
 * entry's writes take turns, so two of them can't undo each other.
 */
function patchEntry(id: string, change: EntryChange) {
  return entryWrites(id, async () => {
    // Else the write could send the old date and move the entry back.
    if (unconfirmed.has(id)) await confirmEntry(id);

    // Read now, so it holds the writes queued before this one.
    const entry = entries.value.find((e) => e.id === id);
    if (!entry) throw new Error("This page was deleted");

    const { entry_date, name, body } = entry;
    try {
      await updateEntry(id, { entry_date, name, body, ...change });
    } catch (e) {
      // A lost reply leaves a move unknown; a 409 refused it. Marked in the
      // queue, so the next write already sees it.
      const moves = (change.entry_date ?? entry_date) !== entry_date;
      const refused = e instanceof Error && "status" in e && e.status === 409;
      if (moves && !refused) unconfirmed.add(id);
      throw e;
    }
  });
}

/** Each entry's typed name, date and body until the server has them, by entry id. */
export const entryDrafts = createDrafts<EntryChange>(patchEntry);

async function removeEntry(id: string) {
  await api.entry.remove(id);
  entryDrafts.discard(id);
  lastRemoved.value = entries.value.find((e) => e.id === id);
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
    confirmEntry,
    removeEntry,
  };
}
