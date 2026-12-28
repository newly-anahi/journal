import { computed, ref } from "vue";

import { api, type Note } from "../api";
import { listedNotes } from "../notes";
import { createReload } from "../reload";
import { createTextDrafts } from "../textDrafts";
import { useTextBox } from "./useTextBox";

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

/**
 * Each note's typed text until the server has it, by id. Saving a blank one
 * deletes the note.
 */
export const noteDrafts = createTextDrafts(
  async (id) => {
    const note = (await api.notes.list()).find((other) => other.id === id);
    putStored(id, note);
    // Never undefined: that drops the text of a new note.
    return note?.text ?? "";
  },
  async (id, text) => {
    if (text.trim() !== "") {
      putStored(id, await api.notes.save(id, text));
      return;
    }

    await api.notes.remove(id);
    putStored(id, undefined);
  },
);

const listed = computed(() => {
  const typed = noteDrafts
    .keys()
    .map((id) => ({ id, text: noteDrafts.get(id)! }));

  return listedNotes(saved.value, typed);
});

async function fetchNotes() {
  saved.value = await api.notes.list();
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

export function useNotes() {
  return { listed, loaded, loadNotes, reloadNotes };
}

/** The box of one note: its text, autosaved. Don't type into it before `loaded`. */
export function useNoteBox(id: string) {
  const box = useTextBox(noteDrafts, id, () => storedOf(id)?.text);
  const stored = computed(() => storedOf(id) !== undefined);
  const changedAt = computed(() => storedOf(id)?.updated_at);

  // Deleting is saving it blank: kept until it works, after earlier saves.
  const remove = () => {
    box.text.value = "";
    box.flush();
  };

  return { ...box, stored, changedAt, remove };
}
