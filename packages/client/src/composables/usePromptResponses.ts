import { ref, shallowRef, watch, type Ref } from "vue";

import { api, type PromptResponse } from "../api";
import { flushDrafts } from "../drafts";
import { messageOf } from "../errors";
import { createReload } from "../reload";

// Rows stored by something other than a list on screen.
const lastShared = shallowRef<PromptResponse[]>([]);

/** Puts stored rows in their entry's lists on screen, by id. */
export const shareRows = (rows: PromptResponse[]): void => {
  lastShared.value = rows;
};

/** The rows of an entry's list, each time one was loaded or reloaded. */
export const lastLoaded = shallowRef<{
  entryId: string;
  rows: PromptResponse[];
}>();

/**
 * One entry's prompt responses, loaded once there is an entry id and emptied
 * when it goes. A failed load lands in `loadError`.
 */
export function usePromptResponses(entryId: Ref<string | undefined>) {
  const responses = ref<PromptResponse[]>([]);
  // True once the first load succeeded, so an empty list is known to be empty.
  const loaded = ref(false);
  // Why the list didn't load, until a load works.
  const loadError = ref<string | null>(null);

  const list = (id: string | undefined) =>
    id === undefined
      ? Promise.resolve([])
      : api.promptResponse.listForEntry(id);

  async function load(id: string) {
    try {
      // An answer still being saved would be missing from the loaded list.
      await flushDrafts();
      const listed = await list(id);
      if (entryId.value !== id) return;

      // Rows shared during the load may be missing from its answer, or newer.
      const shared = new Map(responses.value.map((item) => [item.id, item]));
      const listedIds = new Set(listed.map((item) => item.id));
      const added = responses.value.filter((item) => !listedIds.has(item.id));
      responses.value = [
        ...listed.map((item) => shared.get(item.id) ?? item),
        ...added,
      ];
      loaded.value = true;
      loadError.value = null;
      lastLoaded.value = { entryId: id, rows: responses.value };
    } catch (e) {
      if (entryId.value === id) loadError.value = messageOf(e);
    }
  }

  /** The first load again, after it failed. */
  async function retryLoad() {
    if (entryId.value !== undefined) await load(entryId.value);
  }

  watch(
    entryId,
    (id) => {
      responses.value = [];
      loaded.value = false;
      loadError.value = null;
      if (id !== undefined) load(id);
    },
    { immediate: true },
  );

  const refresh = createReload(responses, () => list(entryId.value));

  async function reload() {
    const id = entryId.value;
    if (id === undefined || !loaded.value) return;

    await refresh();
    if (entryId.value === id) {
      lastLoaded.value = { entryId: id, rows: responses.value };
    }
  }

  // Sync, or two answers saved in one tick would leave the first one out.
  watch(
    lastShared,
    (rows) => {
      for (const row of rows) {
        if (row.entry_id !== entryId.value) continue;

        const index = responses.value.findIndex((item) => item.id === row.id);
        if (index === -1) responses.value.push(row);
        else responses.value[index] = row;
      }
    },
    { flush: "sync" },
  );

  return { responses, loaded, loadError, reload, retryLoad };
}
