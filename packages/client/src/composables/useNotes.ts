import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import { api, type Note } from "../api";
import { listedNotes } from "../notes";
import { createFirstLoad, createReload } from "../reload";
import { createTextDrafts } from "../textDrafts";
import { useTextBox } from "./useTextBox";
import {
  binNoteUploads,
  isNoteBinned,
  lastRecording,
  unbinNote,
  unsentNoteIds,
} from "./useUploads";

// Module-level singleton: the notes as the server has them.
const saved = ref<Note[]>([]);
const loaded = ref(false);

const storedOf = (id: string): Note | undefined => {
  return saved.value.find((note) => note.id === id);
};

// No note takes it off the list.
const putStored = (id: string, note: Note | undefined): void => {
  const others = saved.value.filter((other) => other.id !== id);
  saved.value = note === undefined ? others : [...others, note];
};

// Uploads under way when their note was binned, by note id.
const clipsDropped = new Map<string, Promise<unknown>>();

/**
 * Each note's typed text until the server has it, by id. Saving a blank one
 * deletes the note, unless it has a voice note. A binned one goes with them.
 */
export const noteDrafts = createTextDrafts(
  async (id) => {
    const note = (await api.notes.list()).find((other) => other.id === id);
    putStored(id, note);
    // Never undefined: that drops the text of a new note.
    return note?.text ?? "";
  },
  async (id, text) => {
    if (text.trim() === "" && isNoteBinned(id)) {
      const running = clipsDropped.get(id);
      await api.notes.remove(id);
      // An upload under way can make the note again.
      if (running) {
        await running;
        await api.notes.remove(id);
      }
      putStored(id, undefined);
      return;
    }

    putStored(id, await api.notes.save(id, text));
  },
);

const listed = computed(() => {
  const typed = noteDrafts
    .keys()
    .map((id) => ({ id, text: noteDrafts.get(id)! }));

  return (
    listedNotes(saved.value, typed, unsentNoteIds.value)
      // Binned, and still to be deleted.
      .filter(
        ({ id }) => !(isNoteBinned(id) && noteDrafts.get(id) !== undefined),
      )
  );
});

// A note a clip made while it's out stays.
const firstLoad = createFirstLoad(saved, () => api.notes.list());

async function fetchNotes() {
  await firstLoad();
  loaded.value = true;
}

// One load at a time, so a slower one can't put an old list back.
let loading: Promise<void> | undefined;

function loadNotes(): Promise<void> {
  loading ??= fetchNotes().finally(() => (loading = undefined));
  return loading;
}

const refreshNotes = createReload(saved, () => api.notes.list());

async function reloadNotes() {
  if (loaded.value) await refreshNotes();
  else await loadNotes();
}

// A stored clip changes its note, made for it if it was missing.
const noteRecorded = (id: string): void => {
  if (isNoteBinned(id)) return;

  const text = storedOf(id)?.text ?? "";
  const updated_at = DateTime.utc().toISO();
  putStored(id, { id, text, updated_at, has_recording: true });
  reloadNotes().catch(() => {});
};

watch(
  lastRecording,
  (recording) => {
    if (recording && recording.note_id !== null) {
      noteRecorded(recording.note_id);
    }
  },
  { flush: "sync" },
);

/**
 * For a note that lost a voice note. A blank one is saved so again, and the
 * server deletes it if that was the last.
 */
export const noteClipRemoved = (id: string): void => {
  const shownText = storedOf(id)?.text ?? "";
  const text = noteDrafts.get(id) ?? shownText;
  if (text.trim() !== "") {
    reloadNotes().catch(() => {});
    return;
  }

  noteDrafts.type(id, text, shownText);
  noteDrafts.flush(id);
};

export function useNotes() {
  return { listed, loaded, loadNotes, reloadNotes };
}

/** The box of one note: its text, autosaved. Don't type into it before `loaded`. */
export function useNoteBox(id: string) {
  unbinNote(id);
  const box = useTextBox(noteDrafts, id, () => storedOf(id)?.text);
  const stored = computed(() => storedOf(id) !== undefined);
  const changedAt = computed(() => storedOf(id)?.updated_at);

  const hasRecording = computed(
    () =>
      (storedOf(id)?.has_recording ?? false) ||
      unsentNoteIds.value.includes(id),
  );

  // The bin. A blank draft: kept until it works, after earlier saves.
  const remove = () => {
    const running = binNoteUploads(id);
    if (running) clipsDropped.set(id, running);
    box.text.value = "";
    box.flush();
  };

  return { ...box, stored, changedAt, hasRecording, remove };
}
