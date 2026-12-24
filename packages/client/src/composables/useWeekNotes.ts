import { computed, ref, shallowReactive } from "vue";

import { api } from "../api";
import { createDrafts } from "../drafts";
import { messageOf } from "../errors";
import { useDraft } from "./useDraft";

// Module-level singleton: every week's box shares one map, keyed by Monday.
const saved = shallowReactive(new Map<string, string>());
const drafts = createDrafts<string>(async (weekStart, text) => {
  await api.weekNote.set(weekStart, text);
  saved.set(weekStart, text);
});
const loaded = ref(false);
const loadError = ref<string | null>(null);
let loading: Promise<void> | null = null;

async function fetchNotes() {
  loadError.value = null;

  try {
    const rows = await api.weekNote.list();
    rows.forEach((row) => saved.set(row.week_start, row.text));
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
  return drafts.get(weekStart) ?? saved.get(weekStart) ?? "";
}

export function useWeekNotes() {
  return { loaded, loadError, loadNotes, noteOf };
}

/** The box of one week: its text, autosaved. Don't type into it before `loaded`. */
export function useWeekNoteBox(weekStart: string) {
  const { error, schedule, flush } = useDraft(drafts, weekStart);

  const text = computed({
    get: () => noteOf(weekStart),
    set: schedule,
  });

  return { text, error, flush };
}
