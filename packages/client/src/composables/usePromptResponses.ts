import { computed, ref, shallowRef, watch, type Ref } from "vue";

import { api, type PromptResponse } from "../api";
import { flushDrafts } from "../drafts";
import { createEntryLists } from "../entryLists";
import { messageOf } from "../errors";

/** The rows of an entry's list, each time one was loaded or reloaded. */
export const lastLoaded = shallowRef<{
  entryId: string;
  rows: PromptResponse[];
}>();

/** Every entry's answers kept in memory. */
export const answerLists = createEntryLists<PromptResponse>(
  (entryId) => api.promptResponse.listForEntry(entryId),
  { landed: (entryId, rows) => (lastLoaded.value = { entryId, rows }) },
);

/** Puts stored rows in their entry's list, by id. */
export const shareRows = (rows: PromptResponse[]): void => {
  rows.forEach((row) => answerLists.put(row.entry_id, row));
};

/**
 * One entry's prompt responses: from memory at once when they are there, and
 * asked for once there is an entry id. A failed first load lands in `loadError`.
 */
export function usePromptResponses(entryId: Ref<string | undefined>) {
  const responses = computed(() => answerLists.listOf(entryId.value));
  // True once the first load succeeded, so an empty list is known to be empty.
  const loaded = computed(() => answerLists.isLoaded(entryId.value));
  // Why the list didn't load, until a load works.
  const loadError = ref<string | null>(null);

  async function load(id: string) {
    // Behind a list already shown, a failure says nothing.
    const isShown = answerLists.isLoaded(id);
    try {
      // An answer still being saved would be missing from the loaded list.
      await flushDrafts();
      await answerLists.ask(id);
      if (entryId.value === id) loadError.value = null;
    } catch (e) {
      if (entryId.value === id && !isShown) loadError.value = messageOf(e);
    }
  }

  /** The first load again, after it failed. */
  async function retryLoad() {
    if (entryId.value !== undefined) await load(entryId.value);
  }

  watch(
    entryId,
    (id) => {
      loadError.value = null;
      if (id !== undefined) load(id);
    },
    { immediate: true },
  );

  async function reload() {
    const id = entryId.value;
    if (id !== undefined && answerLists.isLoaded(id)) await answerLists.ask(id);
  }

  return { responses, loaded, loadError, reload, retryLoad };
}
