import { DateTime } from "luxon";
import { ref, shallowReactive } from "vue";

import { api, type Prompt } from "../api";
import type { BankGroup } from "../dayQuestions";
import { createDrafts } from "../drafts";
import { isGone, messageOf } from "../errors";
import { createReload, createSharedLoad } from "../reload";
import { sortByName } from "../sort";
import { useEntries } from "./useEntries";
import { shareRows } from "./usePromptResponses";

const {
  loaded: entriesLoaded,
  loadError: entriesError,
  findEntry,
  reloadEntries,
} = useEntries();

// Module-level singleton: every day shows the one bank.
const bank = ref<BankGroup[]>([]);
const loaded = ref(false);
const error = ref<string | null>(null);

/** Sets the server said are deleted, until the bank loads again. */
export const goneSets = shallowReactive(new Set<string>());

async function listBank(): Promise<BankGroup[]> {
  const [groups, prompts] = await Promise.all([
    api.promptGroup.list(),
    api.prompt.list(),
  ]);

  return sortByName(groups).map((group) => ({
    ...group,
    prompts: prompts.filter((prompt) => prompt.group_id === group.id),
  }));
}

// Loads again when a change landed meanwhile: the answer may lack it.
const refreshBank = createReload(bank, listBank);

async function fetchBank() {
  await refreshBank();
  loaded.value = true;
  error.value = null;
  goneSets.clear();
}

// Rejects without a word in `error`.
const askForBank = createSharedLoad(fetchBank);

/** Loads the sets with their prompts. A failure keeps the bank there was. */
async function loadPromptBank(): Promise<void> {
  try {
    await askForBank();
  } catch (e) {
    error.value = messageOf(e);
  }
}

// ============= Changes =============

async function createSet(id: string, name: string): Promise<string> {
  const group = await api.promptGroup.create({ id, name, description: null });
  // A load, or an earlier send, may have listed it.
  const prompts = bank.value.find((g) => g.id === group.id)?.prompts ?? [];
  const others = bank.value.filter((g) => g.id !== group.id);
  bank.value = sortByName([...others, { ...group, prompts }]);
  return group.id;
}

async function removeSet(id: string) {
  await api.promptGroup.remove(id);
  setDayDrafts.discard(id);
  bank.value = bank.value.filter((g) => g.id !== id);
}

// A set or a question deleted elsewhere: loads the bank, then throws.
async function reloadIfGone<T>(change: () => Promise<T>): Promise<T> {
  try {
    return await change();
  } catch (e) {
    if (isGone(e)) await loadPromptBank();
    throw e;
  }
}

async function changeSet(
  id: string,
  change: { name?: string; days?: number[] },
) {
  const changed = await reloadIfGone(() => api.promptGroup.update(id, change));

  const sets = bank.value.map((g) => (g.id === id ? { ...g, ...changed } : g));
  bank.value = sortByName(sets);
}

function renameSet(id: string, name: string) {
  return changeSet(id, { name });
}

/** Each set's new weekdays until the server has them, by set id. */
export const setDayDrafts = createDrafts<number[]>(async (id, days) => {
  try {
    await changeSet(id, { days });
  } catch (e) {
    // Deleted elsewhere: the change is dropped and the bank says why.
    if (!isGone(e)) throw e;
  }
}, "changes");

/** The set's weekdays as picked, saved or not. */
export const shownSetDays = (set: { id: string; days: number[] }): number[] => {
  return setDayDrafts.get(set.id) ?? set.days;
};

// A day keeps a started set's stored rows, so today gets the new one too.
async function addToToday(question: Prompt) {
  // The day may have been started on another device.
  await reloadEntries();
  if (!entriesLoaded.value) {
    throw new Error(entriesError.value ?? "Entries not loaded");
  }

  const entry = findEntry(DateTime.now().toISODate());
  if (!entry) return;

  const rows = await api.promptResponse.listForEntry(entry.id);
  const own = rows.filter((row) => row.prompt_group_id === question.group_id);
  const has = own.some((row) => row.prompt_text === question.text);
  if (own.length === 0 || has) return;

  const added = await api.promptResponse.create(entry.id, {
    prompt_text: question.text,
    prompt_group_id: question.group_id,
  });
  shareRows([added]);
}

async function createQuestion(id: string, setId: string, text: string) {
  const prompt = await reloadIfGone(() =>
    api.prompt.create({ id, group_id: setId, text }),
  );

  const set = bank.value.find((g) => g.id === setId);
  if (set) {
    // A load, or an earlier send, may have listed it.
    const index = set.prompts.findIndex((p) => p.id === prompt.id);
    if (index === -1) set.prompts.push(prompt);
    else set.prompts[index] = prompt;
  }

  await addToToday(prompt);
}

async function rewordQuestion(id: string, text: string) {
  const prompt = await reloadIfGone(() => api.prompt.update(id, { text }));

  for (const set of bank.value) {
    const index = set.prompts.findIndex((p) => p.id === id);
    if (index !== -1) set.prompts[index] = prompt;
  }
}

async function removeQuestion(id: string) {
  await api.prompt.remove(id);

  for (const set of bank.value) {
    set.prompts = set.prompts.filter((p) => p.id !== id);
  }
}

export function usePromptBank() {
  return {
    bank,
    loaded,
    error,
    loadPromptBank,
    askForBank,
    createSet,
    renameSet,
    removeSet,
    createQuestion,
    rewordQuestion,
    removeQuestion,
  };
}
