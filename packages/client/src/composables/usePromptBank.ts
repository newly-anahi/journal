import { reactive, ref, shallowReactive } from "vue";

import { api } from "../api";
import type { BankGroup } from "../dayQuestions";
import { createDrafts, trackBoxes } from "../drafts";
import { isGone, messageOf } from "../errors";
import { createReload } from "../reload";
import { sortByName } from "../sort";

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

/** Loads the sets with their prompts. A failure keeps the bank there was. */
async function loadPromptBank(): Promise<void> {
  try {
    await refreshBank();
    loaded.value = true;
    error.value = null;
    goneSets.clear();
  } catch (e) {
    error.value = messageOf(e);
  }
}

// ============= Changes =============

async function createSet(name: string): Promise<string> {
  const group = await api.promptGroup.create({ name, description: null });
  // A load may have brought it first.
  if (!bank.value.some((g) => g.id === group.id)) {
    bank.value = sortByName([...bank.value, { ...group, prompts: [] }]);
  }
  return group.id;
}

async function removeSet(id: string) {
  await api.promptGroup.remove(id);

  // What was typed for the set goes with it.
  const set = bank.value.find((g) => g.id === id);
  set?.prompts.forEach((prompt) => questionTextDrafts.discard(prompt.id));
  newTexts.delete(id);
  bank.value = bank.value.filter((g) => g.id !== id);
}

async function createQuestion(setId: string, text: string) {
  const prompt = await api.prompt.create({ group_id: setId, text });

  const set = bank.value.find((g) => g.id === setId);
  // A load may have brought it first.
  if (set && !set.prompts.some((p) => p.id === prompt.id)) {
    set.prompts.push(prompt);
  }
}

async function rewordQuestion(id: string, text: string) {
  let prompt;
  try {
    prompt = await api.prompt.update(id, { text });
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the wording is dropped and the bank says why.
    await loadPromptBank();
    return;
  }

  for (const set of bank.value) {
    const index = set.prompts.findIndex((p) => p.id === id);
    if (index !== -1) set.prompts[index] = prompt;
  }
}

/** Each question's new wording until the server has it, by prompt id. */
export const questionTextDrafts = createDrafts<string>(rewordQuestion);

async function removeQuestion(id: string) {
  await api.prompt.remove(id);
  questionTextDrafts.discard(id);

  for (const set of bank.value) {
    set.prompts = set.prompts.filter((p) => p.id !== id);
  }
}

// ============= New sets and questions =============

type NewText = { text: string; saving: boolean; failed: boolean };

/** The box of a new set's name. A new question's box is its set's id. */
export const NEW_SET = "new-set";

// Module-level: a box's text outlives its dialog.
const newTexts = reactive(new Map<string, NewText>());

function newTextOf(key: string): NewText {
  if (!newTexts.has(key)) {
    newTexts.set(key, { text: "", saving: false, failed: false });
  }
  return newTexts.get(key)!;
}

/** Whether the key's box holds text that isn't on its way. */
const isUnsent = (key: string) => {
  const box = newTexts.get(key);
  return box !== undefined && !box.saving && box.text.trim() !== "";
};

// Undefined when there was nothing to send, or it failed.
async function sendNew<T>(
  key: string,
  create: (text: string) => Promise<T>,
): Promise<T | undefined> {
  const box = newTextOf(key);
  const sent = box.text.trim();
  // An emptied box has nothing left to fail.
  if (sent === "") box.failed = false;
  if (sent === "" || box.saving) return undefined;

  box.saving = true;
  box.failed = false;
  try {
    const created = await create(sent);
    // More may have been typed meanwhile.
    if (box.text.trim() === sent) box.text = "";
    return created;
  } catch {
    box.failed = true;
    return undefined;
  } finally {
    box.saving = false;
  }
}

/** Adds the set named in its box, and resolves to its id. */
function addSet() {
  return sendNew(NEW_SET, createSet);
}

function addQuestion(setId: string) {
  return sendNew(setId, (text) => createQuestion(setId, text));
}

trackBoxes(() =>
  [...newTexts].map(([key, box]) => ({
    box,
    send: () => (key === NEW_SET ? addSet() : addQuestion(key)),
  })),
);

export function usePromptBank() {
  return {
    bank,
    loaded,
    error,
    loadPromptBank,
    newTextOf,
    isUnsent,
    addSet,
    removeSet,
    addQuestion,
    removeQuestion,
  };
}
