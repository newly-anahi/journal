import { computed, ref } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createReload } from "../reload";
import { createTextDrafts } from "../textDrafts";
import { useDraft } from "./useDraft";

// Module-level singleton: every week's box shares one map, keyed by Sunday.
const saved = ref(new Map<string, string>());
/** Each week's typed note until the server has it, by Sunday. */
export const weekNoteDrafts = createTextDrafts(
  async (weekStart) => {
    const text = (await listWeekNotes()).get(weekStart) ?? "";
    saved.value.set(weekStart, text);
    return text;
  },
  async (weekStart, text) => {
    await api.weekNote.set(weekStart, text);
    saved.value.set(weekStart, text);
  },
);
const loaded = ref(false);
const loadError = ref<string | null>(null);
let loading: Promise<void> | null = null;

async function listWeekNotes() {
  const rows = await api.weekNote.list();

  return new Map(rows.map((row) => [row.week_start, row.text]));
}

const refreshWeekNotes = createReload(saved, listWeekNotes);

async function reloadWeekNotes() {
  if (loaded.value) await refreshWeekNotes();
  else await loadWeekNotes();
}

async function fetchWeekNotes() {
  try {
    saved.value = await listWeekNotes();
    loaded.value = true;
    loadError.value = null;
  } catch (e) {
    loadError.value = messageOf(e);
    loading = null;
  }
}

/** Loads once; after a failure, the next call tries again. Never rejects: see `loadError`. */
function loadWeekNotes() {
  loading ??= fetchWeekNotes();
  return loading;
}

/** The week's text as last typed, `""` for a week without a note. */
function weekNoteOf(weekStart: string): string {
  return weekNoteDrafts.get(weekStart) ?? saved.value.get(weekStart) ?? "";
}

export function useWeekNotes() {
  return { loaded, loadError, loadWeekNotes, reloadWeekNotes, weekNoteOf };
}

/** The box of one week: its text, autosaved. Don't type into it before `loaded`. */
export function useWeekNoteBox(weekStart: string) {
  const { error, flush } = useDraft(weekNoteDrafts, weekStart);

  const text = computed({
    get: () => weekNoteOf(weekStart),
    set: (typed: string) => {
      weekNoteDrafts.type(weekStart, typed, saved.value.get(weekStart) ?? "");
    },
  });
  const pending = computed(() => weekNoteDrafts.get(weekStart) !== undefined);

  return { text, pending, error, flush };
}
