import { entryDrafts, useEntries } from "./composables/useEntries";
import { sendClipsOf } from "./composables/useRecordings";
import { noteDrafts } from "./composables/useWeekNotes";
import { newNameDrafts } from "./dayName";
import { dayDrafts } from "./dayText";
import { questionDrafts } from "./dayQuestions";
import { flushDrafts, hasFailedDrafts, type Drafts } from "./drafts";
import { weekOf } from "./habitWeek";

// Whether the server has the draft of `key` after trying.
const saveDraft = async <T>(drafts: Drafts<T>, key: string) => {
  await drafts.flush(key);
  // A save that merged in stored text leaves the two still to send.
  if (drafts.errorOf(key) === null) await drafts.flush(key);

  return drafts.get(key) === undefined;
};

// A name typed before the page was made is handed to the page first.
const saveName = async (date: string, entryId: string) => {
  if (!(await saveDraft(newNameDrafts, date))) return false;

  const id = useEntries().findEntry(date)?.id ?? entryId;
  return saveDraft(entryDrafts, id);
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
    saveName(date, entryId),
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

/** As `savePage` for each day of a week, with the week's note. */
export const saveWeek = async (weekStart: string): Promise<string[]> => {
  const { findEntry } = useEntries();
  const [noteSaved, ...days] = await Promise.all([
    saveDraft(noteDrafts, weekStart),
    ...weekOf(weekStart).map((date) =>
      savePage(date, findEntry(date)?.id ?? ""),
    ),
  ]);

  const unsaved = new Set(days.flat());
  if (!noteSaved) unsaved.add("the week's note");
  return [...unsaved];
};

/** Saves everything typed and recorded, as `savePage` does for one page. */
export const saveAll = async (): Promise<string[]> => {
  const [, clips] = await Promise.all([
    // Twice: a save that merged in stored text leaves the two still to send.
    flushDrafts().then(flushDrafts),
    sendClipsOf(""),
  ]);

  const unsaved: string[] = [];
  if (hasFailedDrafts("text")) unsaved.push("some text");
  if (clips > 0) unsaved.push(counted(clips, "voice note"));
  return unsaved;
};
