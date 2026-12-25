import { watch } from "vue";

import { api, type Prompt, type PromptGroup, type PromptResponse } from "./api";
import { lastRemoved, useEntries } from "./composables/useEntries";
import { goneSets } from "./composables/usePromptBank";
import { lastLoaded, shareRows } from "./composables/usePromptResponses";
import type { RecordingStrip } from "./composables/useRecordings";
import { createDrafts, type Drafts } from "./drafts";

// The set id of a question that has no set.
const NO_SET = "other";
const NO_SET_NAME = "Questions";

const { entries, findEntry, ensureEntry } = useEntries();

/** A set of the question bank with its prompts, in their order. */
export type BankGroup = PromptGroup & { prompts: Prompt[] };

export type DayQuestion = {
  key: string;
  text: string;
  /** Undefined until the question is stored on the day. */
  response: PromptResponse | undefined;
};

export type DayQuestionSet = {
  id: string;
  name: string;
  questions: DayQuestion[];
};

// ============= Keys =============

type QuestionId = {
  date: string;
  setId: string;
  /** Which of the set's questions with this wording, from 0. */
  nth: number;
  wording: string;
};

// The wording comes last, so nothing in it can break the reading.
const questionKey = (id: QuestionId): string => {
  return [id.date, id.setId, id.nth, id.wording].join("/");
};

const readQuestionKey = (key: string): QuestionId => {
  const [date, setId, nth, ...wording] = key.split("/");

  return {
    date: date!,
    setId: setId!,
    nth: Number(nth),
    wording: wording.join("/"),
  };
};

// The keys of one day's questions, in the order given.
const keysFor = (
  date: string,
  questions: Array<{ setId: string; wording: string }>,
): string[] => {
  const seen = new Map<string, number>();

  return questions.map(({ setId, wording }) => {
    const same = `${setId}/${wording}`;
    const nth = seen.get(same) ?? 0;
    seen.set(same, nth + 1);

    return questionKey({ date, setId, nth, wording });
  });
};

const rowKeys = (date: string, rows: PromptResponse[]): string[] => {
  const questions = rows.map((row) => ({
    setId: row.prompt_group_id ?? NO_SET,
    wording: row.prompt_text,
  }));

  return keysFor(date, questions);
};

// ============= The day's sets =============

/** The sets the screen of `date` shows: the bank's, then the questions of no listed set. */
export const dayQuestions = (
  responses: PromptResponse[],
  groups: BankGroup[],
  date: string,
): DayQuestionSet[] => {
  const keys = rowKeys(date, responses);
  const stored = responses.map((response, index) => ({
    key: keys[index]!,
    text: response.prompt_text,
    response,
  }));

  const present = groups.filter((group) => !goneSets.has(group.id));
  const sets: DayQuestionSet[] = present.map((group) => {
    const own = stored.filter((q) => q.response.prompt_group_id === group.id);
    if (own.length > 0) {
      return { id: group.id, name: group.name, questions: own };
    }

    const bankKeys = keysFor(
      date,
      group.prompts.map((p) => ({ setId: group.id, wording: p.text })),
    );
    const questions = group.prompts.map((prompt, index) => ({
      key: bankKeys[index]!,
      text: prompt.text,
      response: undefined,
    }));

    return { id: group.id, name: group.name, questions };
  });

  const listed = new Set(present.map((group) => group.id));
  const unlisted = stored.filter(
    (q) => !listed.has(q.response.prompt_group_id ?? NO_SET),
  );
  sets.push({ id: NO_SET, name: NO_SET_NAME, questions: unlisted });

  return sets.filter((set) => set.questions.length > 0);
};

// ============= Answer rows =============

// The stored row of each question seen, by key.
const known = new Map<string, { id: string; entryId: string }>();
const locating = new Map<string, Promise<string>>();

const remember = (date: string, rows: PromptResponse[]): void => {
  const keys = rowKeys(date, rows);
  rows.forEach((row, index) => {
    known.set(keys[index]!, { id: row.id, entryId: row.entry_id });
  });
};

watch(
  lastLoaded,
  (load) => {
    if (!load) return;

    const ids = new Set(load.rows.map((row) => row.id));
    for (const [key, row] of known) {
      if (row.entryId === load.entryId && !ids.has(row.id)) known.delete(key);
    }

    const entry = entries.value.find((e) => e.id === load.entryId);
    if (entry) remember(entry.entry_date, load.rows);
  },
  { flush: "sync" },
);

// Undefined also once the day's entry is not the one the row was on.
const knownId = (key: string): string | undefined => {
  const row = known.get(key);
  const { date } = readQuestionKey(key);

  return row && findEntry(date)?.id === row.entryId ? row.id : undefined;
};

const forgetDate = (date: string): void => {
  for (const key of known.keys()) {
    if (readQuestionKey(key).date === date) known.delete(key);
  }
};

const isNotFound = (e: unknown): boolean => {
  return e instanceof Error && "status" in e && e.status === 404;
};

// The row of a question in its set, adding the set to the day. Undefined when
// the server has no such set or entry.
const storeInSet = async (
  entryId: string,
  question: QuestionId,
): Promise<PromptResponse | undefined> => {
  const { date, setId, nth, wording } = question;

  try {
    const rows = await api.entry.addPromptGroup(entryId, { group_id: setId });
    remember(date, rows);
    shareRows(rows);

    const same = rows.filter((row) => row.prompt_text === wording);
    // None: the set was added in an older wording.
    return (
      same.at(nth) ??
      (await api.promptResponse.create(entryId, {
        prompt_text: wording,
        prompt_group_id: setId,
      }))
    );
  } catch (e) {
    if (!isNotFound(e)) throw e;
    return undefined;
  }
};

const storeQuestion = async (key: string): Promise<string> => {
  const question = readQuestionKey(key);
  const entry = await ensureEntry(question.date);

  let row =
    question.setId === NO_SET
      ? undefined
      : await storeInSet(entry.id, question);

  if (!row) {
    // With no set named, a 404 can only mean the entry is gone.
    try {
      row = await api.promptResponse.create(entry.id, {
        prompt_text: question.wording,
      });
    } catch (e) {
      if (isNotFound(e)) forgetDate(question.date);
      throw e;
    }
    // The entry took the row, so it was the set that was gone.
    if (question.setId !== NO_SET) goneSets.add(question.setId);
  }

  known.set(key, { id: row.id, entryId: row.entry_id });
  shareRows([row]);
  return row.id;
};

/** The id of a question's answer row, storing the question first when it has none. */
export const locateAnswer = (key: string): Promise<string> => {
  const id = knownId(key);
  if (id !== undefined) return Promise.resolve(id);

  const running = locating.get(key);
  if (running) return running;

  const stored = storeQuestion(key).finally(() => locating.delete(key));
  locating.set(key, stored);
  return stored;
};

// ============= Typed answers =============

// Keys typed into a box that showed no stored text, each with the text last sent.
const unseen = new Map<string, string | undefined>();

const forgetAnswer = (key: string): void => {
  questionDrafts.discard(key);
  unseen.delete(key);
};

const storedRow = async (
  key: string,
  id: string,
): Promise<PromptResponse | undefined> => {
  const entry = await ensureEntry(readQuestionKey(key).date);
  const rows = await api.promptResponse.listForEntry(entry.id);

  return rows.find((row) => row.id === id);
};

/** Typed answers until the server has them, by question key. Write through `typeAnswer`. */
export const questionDrafts: Drafts<string> = createDrafts(async (key) => {
  const id = await locateAnswer(key);
  const row = unseen.has(key) ? await storedRow(key, id) : undefined;
  // Erased while the question was being stored.
  const text = questionDrafts.get(key);
  if (text === undefined) return;

  // Text written elsewhere and never shown here stays, above what was typed.
  const stored = row?.response ?? "";
  if (row && stored.trim() !== "" && stored !== unseen.get(key)) {
    shareRows([row]);
    if (text.trim() === "") return forgetAnswer(key);

    unseen.delete(key);
    // The scheduled save sends the two together.
    questionDrafts.schedule(key, `${stored}\n\n${text}`);
    return;
  }

  // A reply can be lost after the server stored the text.
  if (unseen.has(key)) unseen.set(key, text);
  const saved = await api.promptResponse.update(id, {
    response: text.trim() === "" ? null : text,
  });
  unseen.delete(key);
  shareRows([saved]);
});

// What was typed for a deleted page goes with it.
watch(
  lastRemoved,
  (entry) => {
    if (!entry) return;

    for (const key of questionDrafts.keys()) {
      if (readQuestionKey(key).date === entry.entry_date) forgetAnswer(key);
    }
  },
  { flush: "sync" },
);

/** `shown` is the stored answer the box had, if any. */
export const typeAnswer = (
  key: string,
  text: string,
  shown?: string | null,
): void => {
  // A blank answer alone stores nothing.
  if (text.trim() === "" && knownId(key) === undefined) {
    return forgetAnswer(key);
  }

  // With a draft, the box shows that and not the stored answer.
  if (questionDrafts.get(key) === undefined) {
    if ((shown ?? "").trim() === "") unseen.set(key, undefined);
    else unseen.delete(key);
  }

  questionDrafts.schedule(key, text);
};

/** The strip of a question's clips, stored or not. */
export const questionStrip = (key: string): RecordingStrip => {
  return {
    target: key,
    locate: async () => {
      const entry = await ensureEntry(readQuestionKey(key).date);
      const answerId = await locateAnswer(key);
      return { entryId: entry.id, answerId };
    },
  };
};
