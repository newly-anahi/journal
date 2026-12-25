import { computed, ref } from "vue";

import { api } from "../api";
import { createDrafts } from "../drafts";
import { messageOf } from "../errors";
import { createReload } from "../reload";
import { useDraft } from "./useDraft";

// Module-level singleton: every week's box shares one map, keyed by Monday.
const saved = ref(new Map<string, string>());
const drafts = createDrafts<string>(async (weekStart, text) => {
  await api.weekNote.set(weekStart, text);
  saved.value.set(weekStart, text);
});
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
}

async function fetchNotes() {
  loadError.value = null;

  try {
    saved.value = await listNotes();
    loaded.value = true;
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
  return drafts.get(weekStart) ?? saved.value.get(weekStart) ?? "";
}

export function useWeekNotes() {
  return { loaded, loadError, loadNotes, reloadNotes, noteOf };
}

/** The box of one week: its text, autosaved. Don't type into it before `loaded`. */
export function useWeekNoteBox(weekStart: string) {
  const { error, schedule, flush } = useDraft(drafts, weekStart);

  const text = computed({
    get: () => noteOf(weekStart),
    set: schedule,
  });
  const pending = computed(() => drafts.get(weekStart) !== undefined);

  return { text, pending, error, flush };
}
