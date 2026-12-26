import { DateTime } from "luxon";
import { watch } from "vue";

import { api, type Prompt, type PromptGroup, type PromptResponse } from "./api";
import {
  lastRemoved,
  markAnswered,
  useEntries,
} from "./composables/useEntries";
import { goneSets, shownSetDays } from "./composables/usePromptBank";
import { lastLoaded, shareRows } from "./composables/usePromptResponses";
import type { RecordingStrip } from "./composables/useRecordings";
import { createTextDrafts, type TextDrafts } from "./textDrafts";

// The set id of a question that has no set.
const NO_SET = "other";
const NO_SET_NAME = "Other questions";

const { entries, findEntry, ensureEntry, reloadEntries } = useEntries();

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

/**
 * The bank's sets split for `date`, with the questions of no listed set last.
 *
 * `sets` are the day's: those with a stored row, an answer waiting to be saved
 * (typed, or a voice note named in `unsent`) or the weekday picked. `others`
 * are the rest, none of their questions stored.
 */
export const dayQuestions = (
  responses: PromptResponse[],
  groups: BankGroup[],
  date: string,
  unsent: string[] = [],
): { sets: DayQuestionSet[]; others: DayQuestionSet[] } => {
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

  const weekday = DateTime.fromISO(date, { zone: "utc" }).weekday;
  const picked = new Set(
    present.filter((g) => shownSetDays(g).includes(weekday)).map((g) => g.id),
  );
  const isWaiting = (key: string) =>
    questionDrafts.get(key) !== undefined || unsent.includes(key);
  const isOfDay = (set: DayQuestionSet) =>
    picked.has(set.id) ||
    set.questions.some((q) => q.response !== undefined || isWaiting(q.key));

  const others = sets.filter((set) => !isOfDay(set));
  const ofDay = sets.filter(isOfDay);
  if (unlisted.length > 0) {
    ofDay.push({ id: NO_SET, name: NO_SET_NAME, questions: unlisted });
  }

  return { sets: ofDay, others };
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

// The day's stored row of a question with no set.
const findUnlisted = async (
  entryId: string,
  { nth, wording }: QuestionId,
): Promise<PromptResponse | undefined> => {
  const rows = await api.promptResponse.listForEntry(entryId);
  const same = rows.filter(
    (row) => row.prompt_group_id === null && row.prompt_text === wording,
  );

  return same.at(nth);
};

const storeQuestion = async (key: string): Promise<string> => {
  const question = readQuestionKey(key);
  const entry = await ensureEntry(question.date);

  let row =
    question.setId === NO_SET
      ? await findUnlisted(entry.id, question)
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

const storedRow = async (
  key: string,
  id: string,
): Promise<PromptResponse | undefined> => {
  const entry = await ensureEntry(readQuestionKey(key).date);
  const rows = await api.promptResponse.listForEntry(entry.id);

  return rows.find((row) => row.id === id);
};

/** Typed answers until the server has them, by question key. Write through `typeAnswer`. */
export const questionDrafts: TextDrafts = createTextDrafts(
  async (key) => {
    // The day's page may have been moved or deleted elsewhere.
    await reloadEntries();
    // Erased, and no row left to erase: none is made.
    const typed = questionDrafts.get(key) ?? "";
    if (knownId(key) === undefined && typed.trim() === "") return undefined;

    const id = await locateAnswer(key);
    const row = await storedRow(key, id);
    if (row) shareRows([row]);

    return row?.response ?? "";
  },
  async (key, text) => {
    const id = await locateAnswer(key);
    const saved = await api.promptResponse.update(id, {
      response: text.trim() === "" ? null : text,
    });
    if (saved.response !== null) markAnswered(saved.entry_id);
    // The day may hold nothing now.
    else reloadEntries().catch(() => {});
    shareRows([saved]);
  },
);

// What was typed for a deleted page goes with it.
watch(
  lastRemoved,
  (entry) => {
    if (!entry) return;

    for (const key of questionDrafts.keys()) {
      if (readQuestionKey(key).date === entry.entry_date) {
        questionDrafts.discard(key);
      }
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
    return questionDrafts.discard(key);
  }

  questionDrafts.type(key, text, shown ?? "");
};

/** The strip of a question's clips, stored or not. */
export const questionStrip = (key: string): RecordingStrip => {
  return {
    target: key,
    place: { kind: "question", key },
    locate: async () => {
      const entry = await ensureEntry(readQuestionKey(key).date);
      const answerId = await locateAnswer(key);
      return { entryId: entry.id, answerId };
    },
  };
};
