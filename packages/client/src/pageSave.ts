import { entryDrafts } from "./composables/useEntries";
import { sendClipsOf } from "./composables/useRecordings";
import { dayDrafts } from "./dayText";
import { questionDrafts } from "./dayQuestions";
import type { Drafts } from "./drafts";

// Whether the server has the draft of `key` after trying.
const saveDraft = async <T>(drafts: Drafts<T>, key: string) => {
  await drafts.flush(key);
  // A save that merged in stored text leaves the two still to send.
  if (drafts.errorOf(key) === null) await drafts.flush(key);

  return drafts.get(key) === undefined;
};

const counted = (count: number, one: string): string => {
  return count === 1 ? `1 ${one}` : `${count} ${one}s`;
};

/**
 * Saves everything typed for the page of `date`. Resolves to what still isn't
 * saved, in words, empty when all of it is.
 */
export const savePageText = async (
  date: string,
  entryId: string,
): Promise<string[]> => {
  const prefix = `${date}/`;
  const keys = questionDrafts.keys().filter((key) => key.startsWith(prefix));

  const [name, diary, ...answers] = await Promise.all([
    saveDraft(entryDrafts, entryId),
    saveDraft(dayDrafts, date),
    ...keys.map((key) => saveDraft(questionDrafts, key)),
  ]);
  const unsavedAnswers = answers.filter((saved) => !saved).length;

  const unsaved: string[] = [];
  if (!name) unsaved.push("the name");
  if (!diary) unsaved.push("the diary");
  if (unsavedAnswers > 0) unsaved.push(counted(unsavedAnswers, "answer"));
  return unsaved;
};

/** As `savePageText`, with the voice notes recorded for the page. */
export const savePage = async (
  date: string,
  entryId: string,
): Promise<string[]> => {
  const [clips, unsaved] = await Promise.all([
    sendClipsOf(`${date}/`),
    savePageText(date, entryId),
  ]);
  if (clips > 0) unsaved.push(counted(clips, "voice note"));
  return unsaved;
};
