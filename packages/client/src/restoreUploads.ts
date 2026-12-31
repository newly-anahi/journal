import { restoreUnsent } from "./composables/useUploads";
import { diaryStrip } from "./dayText";
import { questionStrip } from "./dayQuestions";
import { readKeptUploads, type KeptPlace } from "./keptUploads";
import { noteStrip } from "./notes";

const stripOf = (place: KeptPlace) => {
  switch (place.kind) {
    case "day":
      return diaryStrip(place.date);
    case "question":
      return questionStrip(place.key);
    case "note":
      return noteStrip(place.id);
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

/** Puts what this device kept back as waiting, and sends it. */
export const restoreUploads = async (): Promise<void> => {
  // Taken at once, or Lock would find nothing left to ask about.
  await readKeptUploads((kept) =>
    restoreUnsent(
      kept.map((upload) => ({ ...upload, ...stripOf(upload.place) })),
    ),
  );
};
