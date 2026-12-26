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

    // A deleted set's typed questions can't be reached again.
    for (const setId of newQuestions.keys()) {
      if (!bank.value.some((g) => g.id === setId)) dropNewQuestions(setId);
    }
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

  // What was typed for the set goes with it.
  const set = bank.value.find((g) => g.id === id);
  set?.prompts.forEach((prompt) => questionTextDrafts.discard(prompt.id));
  dropNewQuestions(id);
  setNameDrafts.discard(id);
  setDayDrafts.discard(id);
  bank.value = bank.value.filter((g) => g.id !== id);
}

async function changeSet(
  id: string,
  change: { name?: string; days?: number[] },
) {
  let changed;
  try {
    changed = await api.promptGroup.update(id, change);
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the change is dropped and the bank says why.
    await loadPromptBank();
    return;
  }

  const sets = bank.value.map((g) => (g.id === id ? { ...g, ...changed } : g));
  bank.value = sortByName(sets);
}

/** Each set's new name until the server has it, by set id. */
export const setNameDrafts = createDrafts<string>((id, name) =>
  changeSet(id, { name: name.trim() }),
);

/** Each set's new weekdays until the server has them, by set id. */
export const setDayDrafts = createDrafts<number[]>(
  (id, days) => changeSet(id, { days }),
  "changes",
);

/** The set's name as typed, saved or not. */
export const shownSetName = (set: { id: string; name: string }): string => {
  return setNameDrafts.get(set.id) ?? set.name;
};

/** The set's weekdays as picked, saved or not. */
export const shownSetDays = (set: { id: string; days: number[] }): number[] => {
  return setDayDrafts.get(set.id) ?? set.days;
};

async function createQuestion(id: string, setId: string, text: string) {
  const prompt = await api.prompt.create({ id, group_id: setId, text });

  const set = bank.value.find((g) => g.id === setId);
  // A load may have brought it first.
  if (set && !set.prompts.some((p) => p.id === prompt.id)) {
    set.prompts.push(prompt);
  }
}

async function rewordQuestion(id: string, text: string) {
  let prompt;
  try {
    prompt = await api.prompt.update(id, { text: text.trim() });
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

// ============= New questions =============

// The id is made once, so a question sent again is the same one.
type NewQuestion = { id: string; text: string; failed: boolean };

type NewQuestions = {
  /** What's in the box, not added yet. */
  text: string;
  /** Added and not stored yet, in the order typed. */
  waiting: NewQuestion[];
  sending: boolean;
};

// By set id. Module-level: they outlive the screen.
const newQuestions = reactive(new Map<string, NewQuestions>());

function newQuestionsOf(setId: string): NewQuestions {
  if (!newQuestions.has(setId)) {
    newQuestions.set(setId, { text: "", waiting: [], sending: false });
  }
  return newQuestions.get(setId)!;
}

// One at a time, so the set keeps the order. A failed one holds back the rest.
async function sendWaiting(setId: string) {
  const queue = newQuestionsOf(setId);
  if (queue.sending) return;

  queue.sending = true;
  let next = queue.waiting.at(0);
  while (next) {
    next.failed = false;
    try {
      await createQuestion(next.id, setId, next.text);
    } catch (e) {
      if (!isGone(e)) {
        next.failed = true;
        break;
      }

      // Emptied, not removed: the page holds it until the bank loads.
      Object.assign(queue, { text: "", waiting: [], sending: false });
      await loadPromptBank();
      return;
    }
    queue.waiting.shift();
    next = queue.waiting.at(0);
  }
  queue.sending = false;
}

/** Takes the box's text as the set's next question. Resolves at once while others are being sent. */
async function addQuestion(setId: string) {
  const queue = newQuestionsOf(setId);
  const text = queue.text.trim();
  if (text === "") return;

  queue.text = "";
  queue.waiting.push({ id: crypto.randomUUID(), text, failed: false });
  // A failed one waits for its retry.
  if (!queue.waiting.at(0)?.failed) await sendWaiting(setId);
}

/** Drops the question that failed, and sends the ones behind it. */
async function dropFailedQuestion(setId: string) {
  const queue = newQuestionsOf(setId);
  if (!queue.waiting.at(0)?.failed) return;

  queue.waiting.shift();
  await sendWaiting(setId);
}

function dropNewQuestions(setId: string) {
  // A send under way reads the list again after its reply.
  const queue = newQuestions.get(setId);
  if (queue) queue.waiting = [];
  newQuestions.delete(setId);
}

trackBoxes(() =>
  [...newQuestions].flatMap(([setId, { text, waiting }]) => {
    const send = () => sendWaiting(setId);
    const typed = { box: { text, saving: false, failed: false }, send };
    const added = waiting.map((question) => ({
      box: { text: question.text, saving: false, failed: question.failed },
      send,
    }));

    return [typed, ...added];
  }),
);

export function usePromptBank() {
  return {
    bank,
    loaded,
    error,
    loadPromptBank,
    newQuestionsOf,
    createSet,
    removeSet,
    addQuestion,
    sendWaiting,
    dropFailedQuestion,
    removeQuestion,
  };
}
