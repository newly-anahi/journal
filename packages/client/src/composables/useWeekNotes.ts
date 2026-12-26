import { computed, ref } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createReload } from "../reload";
import { createTextDrafts } from "../textDrafts";
import { useDraft } from "./useDraft";

// Module-level singleton: every week's box shares one map, keyed by Sunday.
const saved = ref(new Map<string, string>());
/** Each week's typed note until the server has it, by Sunday. */
export const noteDrafts = createTextDrafts(
  async (weekStart) => {
    const text = (await listNotes()).get(weekStart) ?? "";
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

async function listNotes() {
  const rows = await api.weekNote.list();

  return new Map(rows.map((row) => [row.week_start, row.text]));
}

const refreshNotes = createReload(saved, listNotes);

async function reloadNotes() {
  if (loaded.value) await refreshNotes();
  else await loadNotes();
}

async function fetchNotes() {
  try {
    saved.value = await listNotes();
    loaded.value = true;
    loadError.value = null;
  } catch (e) {
    loadError.value = messageOf(e);
    loading = null;
  }
}

/** Loads once; after a failure, the next call tries again. Never rejects: see `loadError`. */
function loadNotes() {
  loading ??= fetchNotes();
  return loading;
}

/** The week's text as last typed, `""` for a week without a note. */
function noteOf(weekStart: string): string {
  return noteDrafts.get(weekStart) ?? saved.value.get(weekStart) ?? "";
}

export function useWeekNotes() {
  return { loaded, loadError, loadNotes, reloadNotes, noteOf };
}

/** The box of one week: its text, autosaved. Don't type into it before `loaded`. */
export function useWeekNoteBox(weekStart: string) {
  const { error, flush } = useDraft(noteDrafts, weekStart);

  const text = computed({
    get: () => noteOf(weekStart),
    set: (typed: string) => {
      noteDrafts.type(weekStart, typed, saved.value.get(weekStart) ?? "");
    },
  });
  const pending = computed(() => noteDrafts.get(weekStart) !== undefined);

  return { text, pending, error, flush };
}
