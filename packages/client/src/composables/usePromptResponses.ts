import { ref, shallowRef, watch, type Ref } from "vue";

import { api, type PromptResponse } from "../api";
import { createDrafts, flushDrafts } from "../drafts";
import { messageOf } from "../errors";
import { createReload } from "../reload";
import { useAction } from "./useAction";
import { markAnswered, useEntries } from "./useEntries";

// The latest answer saved, for the lists on screen.
const lastSaved = shallowRef<PromptResponse>();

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
 * Typed answers until the server has them, by prompt response id. An answer
 * cleared back to blank is saved as "unanswered" (null), not an empty string.
 */
export const answerDrafts = createDrafts<string>(async (id, text) => {
  const saved = await api.promptResponse.update(id, {
    response: text.trim() === "" ? null : text,
  });
  if (saved.response !== null) markAnswered(saved.entry_id);
  // The day may hold nothing now.
  else {
    useEntries()
      .reloadEntries()
      .catch(() => {});
  }
  lastSaved.value = saved;
});

/**
 * One entry's prompt responses, loaded once there is an entry id and emptied
 * when it goes, plus the actions that change them, which need one. A failed load
 * lands in `loadError`, a failed action in `error`; `attempt` lets the owner
 * record its own failures there too.
 */
export function usePromptResponses(entryId: Ref<string | undefined>) {
  const { error, attempt } = useAction();
  const responses = ref<PromptResponse[]>([]);
  // True once the first load succeeded, so an empty list is known to be empty.
  const loaded = ref(false);
  // Why the list didn't load, until a load works. `error` is the actions'.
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

  const requireEntryId = (): string => {
    if (entryId.value === undefined) throw new Error("No entry yet");
    return entryId.value;
  };

  // Sync, or two answers saved in one tick would leave the first one out.
  watch(
    lastSaved,
    (saved) => {
      const index = responses.value.findIndex((item) => item.id === saved?.id);
      if (saved && index !== -1) responses.value[index] = saved;
    },
    { flush: "sync" },
  );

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

  // A one-off prompt typed onto the entry, not from the prompt bank.
  function addPrompt(text: string): Promise<boolean> {
    return attempt(async () => {
      const created = await api.promptResponse.create(requireEntryId(), {
        prompt_text: text,
      });
      // A reload may have brought it first.
      if (!responses.value.some((item) => item.id === created.id)) {
        responses.value.push(created);
      }
    });
  }

  /** Attaches a copy of every prompt in each group, one group at a time. A group already attached adds nothing. */
  function addGroups(groupIds: string[]): Promise<boolean> {
    return attempt(async () => {
      for (const groupId of groupIds) {
        const created = await api.entry.addPromptGroup(requireEntryId(), {
          group_id: groupId,
        });
        const listed = new Set(responses.value.map((item) => item.id));
        responses.value.push(...created.filter((item) => !listed.has(item.id)));
      }
    });
  }

  function removePrompt(id: string): Promise<boolean> {
    return attempt(async () => {
      await api.promptResponse.remove(id);
      answerDrafts.discard(id);
      responses.value = responses.value.filter((item) => item.id !== id);
    });
  }

  return {
    responses,
    loaded,
    loadError,
    error,
    attempt,
    reload,
    retryLoad,
    addPrompt,
    addGroups,
    removePrompt,
  };
}
