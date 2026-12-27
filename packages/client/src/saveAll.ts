import { sendAllUnsent } from "./composables/useUploads";
import { flushDrafts, hasUnsavedDrafts } from "./drafts";
import { namedFiles } from "./unsaved";

/**
 * Saves everything typed, recorded and picked. Resolves to what of the text and
 * files still isn't saved, in words, empty when all of it is.
 */
export const saveAll = async (): Promise<string[]> => {
  const [, files] = await Promise.all([
    // Twice: a save that merged in stored text leaves the two still to send.
    flushDrafts().then(flushDrafts),
    sendAllUnsent(),
  ]);

  const unsaved: string[] = [];
  if (hasUnsavedDrafts("text")) unsaved.push("some text");
  return [...unsaved, ...namedFiles(files)];
};
