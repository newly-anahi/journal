import { describe, expect, it } from "vitest";

import {
  savingFilesLabel,
  unsavedFilesLabel,
  unsavedLockQuestion,
} from "./unsaved";

const counts = (notes: number, photos = 0) => ({ notes, photos });

describe("unsavedFilesLabel", () => {
  it("counts one and several", () => {
    expect(unsavedFilesLabel(counts(1))).toBe("1 voice note isn't saved");
    expect(unsavedFilesLabel(counts(2))).toBe("2 voice notes aren't saved");
    expect(unsavedFilesLabel(counts(0, 1))).toBe("1 photo isn't saved");
    expect(unsavedFilesLabel(counts(2, 1))).toBe(
      "2 voice notes and 1 photo aren't saved",
    );
    expect(savingFilesLabel(counts(1, 3))).toBe(
      "Saving 1 voice note and 3 photos...",
    );
  });
});

describe("unsavedLockQuestion", () => {
  it("names what would be lost", () => {
    expect(unsavedLockQuestion(false, false, counts(1))).toBe(
      "1 voice note isn't saved. Lock and lose it?",
    );
    expect(unsavedLockQuestion(false, false, counts(2))).toBe(
      "2 voice notes aren't saved. Lock and lose them?",
    );
    expect(unsavedLockQuestion(false, false, counts(1, 1))).toBe(
      "1 voice note and 1 photo aren't saved. Lock and lose them?",
    );
    expect(unsavedLockQuestion(true, false, counts(0))).toBe(
      "Some text isn't saved. Lock and lose it?",
    );
    expect(unsavedLockQuestion(true, false, counts(1))).toBe(
      "Some text and 1 voice note aren't saved. Lock and lose them?",
    );
    expect(unsavedLockQuestion(true, true, counts(2, 1))).toBe(
      "Some things, 2 voice notes and 1 photo aren't saved. Lock and lose them?",
    );
  });

  it("claims no count while the kept files aren't all counted", () => {
    const unchecked =
      "Some voice notes and photos may not be saved. Lock and lose them?";
    expect(unsavedLockQuestion(false, false, counts(0), true)).toBe(unchecked);
    expect(unsavedLockQuestion(true, false, counts(1), true)).toBe(
      `Some text isn't saved. ${unchecked}`,
    );
  });
});
