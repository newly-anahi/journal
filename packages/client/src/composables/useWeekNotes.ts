import { ref } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createReload, createSharedLoad } from "../reload";
import { createTextDrafts } from "../textDrafts";
import { useTextBox } from "./useTextBox";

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
  saved.value = await listWeekNotes();
  loaded.value = true;
  loadError.value = null;
}

// Rejects without a word in `loadError`.
const askForWeekNotes = createSharedLoad(fetchWeekNotes);

/** Loads once; after a failure, the next call tries again. Never rejects: see `loadError`. */
async function loadWeekNotes() {
  if (loaded.value) return;

  try {
    await askForWeekNotes();
  } catch (e) {
    loadError.value = messageOf(e);
  }
}

/** The week's text as last typed, `""` for a week without a note. */
function weekNoteOf(weekStart: string): string {
  return weekNoteDrafts.get(weekStart) ?? saved.value.get(weekStart) ?? "";
}

export function useWeekNotes() {
  return {
    loaded,
    loadError,
    loadWeekNotes,
    askForWeekNotes,
    reloadWeekNotes,
    weekNoteOf,
  };
}

/** The box of one week: its text, autosaved. Don't type into it before `loaded`. */
export function useWeekNoteBox(weekStart: string) {
  return useTextBox(weekNoteDrafts, weekStart, () =>
    saved.value.get(weekStart),
  );
}
