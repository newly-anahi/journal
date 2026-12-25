import { restoreUnsent } from "./composables/useRecordings";
import { diaryStrip } from "./dayText";
import { questionStrip } from "./dayQuestions";
import { readKeptClips, type ClipPlace } from "./keptClips";

const stripOf = (place: ClipPlace) => {
  switch (place.kind) {
    case "day":
      return diaryStrip(place.date);
    case "question":
      return questionStrip(place.key);
    case "rows": {
      const { entryId, answerId } = place;
      return {
        target: answerId ?? `${entryId}/body`,
        place,
        locate: () => Promise.resolve({ entryId, answerId }),
      };
    }
  }
};

/** Puts the clips this device kept back as waiting, and sends them. */
export const restoreClips = async (): Promise<void> => {
  const kept = await readKeptClips();

  restoreUnsent(kept.map((clip) => ({ ...clip, ...stripOf(clip.place) })));
};
