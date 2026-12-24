import { computed, ref, shallowReactive } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import type { MoodLevel } from "../mood";

// Module-level singleton: every picker and the calendar share one map.
const saved = shallowReactive(new Map<string, MoodLevel>());
// The latest tap still saving, per day. A null level is a clear.
const pending = shallowReactive(new Map<string, { level: MoodLevel | null }>());
const inOrder = createKeyedQueue();
const loadError = ref<string | null>(null);
let loading: Promise<void> | null = null;
// Days written while the list was loading: its rows for them can be older.
const writtenSinceLoad = new Set<string>();

// What the screen shows: the saved moods with the taps still saving on top.
const moods = computed(() => {
  const shown = new Map(saved);
  pending.forEach((tap, date) => {
    if (tap.level === null) shown.delete(date);
    else shown.set(date, tap.level);
  });

  return shown;
});

async function fetchMoods() {
  loadError.value = null;
  writtenSinceLoad.clear();

  try {
    const rows = await api.mood.list();
    rows
      .filter((row) => !writtenSinceLoad.has(row.mood_date))
      .forEach((row) => saved.set(row.mood_date, row.level));
  } catch (e) {
    loadError.value = messageOf(e);
    loading = null;
  }
}

/** Loads once; after a failure, the next call tries again. Never rejects: see `loadError`. */
function loadMoods() {
  loading ??= fetchMoods();
  return loading;
}

async function write(date: string, level: MoodLevel | null) {
  if (level === null) {
    await api.mood.clear(date);
    saved.delete(date);
  } else {
    await api.mood.set(date, level);
    saved.set(date, level);
  }

  writtenSinceLoad.add(date);
}

// Shows the tap at once. Rejects only for the day's latest tap, after which the
// day shows what was last saved.
async function save(date: string, level: MoodLevel | null) {
  const tap = { level };
  pending.set(date, tap);

  try {
    await inOrder(date, () => write(date, level));
  } catch (e) {
    if (pending.get(date) === tap) throw e;
  } finally {
    if (pending.get(date) === tap) pending.delete(date);
  }
}

function setMood(date: string, level: MoodLevel) {
  return save(date, level);
}

function clearMood(date: string) {
  return save(date, null);
}

export function useMoods() {
  return { moods, loadError, loadMoods, setMood, clearMood };
}
