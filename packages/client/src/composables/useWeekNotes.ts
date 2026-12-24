import { computed, ref, shallowReactive } from "vue";

import { api } from "../api";
import { messageOf } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import { useAction } from "./useAction";
import { useAutosave } from "./useAutosave";

// Module-level singleton: every week's box shares one map, keyed by Monday.
const saved = shallowReactive(new Map<string, string>());
// Typed text the server doesn't have yet. It outlives the box it was typed in.
const drafts = shallowReactive(new Map<string, string>());
const inOrder = createKeyedQueue();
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

// The draft is read when the write runs, so a write queued late never sends old text.
function saveDraft(weekStart: string) {
  return inOrder(weekStart, async () => {
    const text = drafts.get(weekStart);
    if (text === undefined) return;

    await api.weekNote.set(weekStart, text);
    saved.set(weekStart, text);
    if (drafts.get(weekStart) === text) drafts.delete(weekStart);
  });
}

export function useWeekNotes() {
  return { loaded, loadError, loadNotes, noteOf };
}

/**
 * The box of one week: its text, autosaved. A draft left unsaved by an earlier
 * box of the week is saved right away. Don't type into it before `loaded`.
 */
export function useWeekNoteBox(weekStart: string) {
  const { error, attempt } = useAction();
  const autosave = useAutosave<string>(() =>
    attempt(() => saveDraft(weekStart)),
  );

  const text = computed({
    get: () => noteOf(weekStart),
    set: (value: string) => {
      drafts.set(weekStart, value);
      autosave.schedule(value);
    },
  });

  const leftover = drafts.get(weekStart);
  if (leftover !== undefined) {
    autosave.schedule(leftover);
    autosave.flush();
  }

  return { text, error, flush: autosave.flush };
}
