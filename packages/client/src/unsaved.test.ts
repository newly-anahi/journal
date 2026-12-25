import { describe, expect, it } from "vitest";

import { unsavedClipsLabel, unsavedLockQuestion } from "./unsaved";

describe("unsavedClipsLabel", () => {
  it("counts one and several", () => {
    expect(unsavedClipsLabel(1)).toBe("1 voice note isn't saved");
    expect(unsavedClipsLabel(2)).toBe("2 voice notes aren't saved");
  });
});

describe("unsavedLockQuestion", () => {
  it("names what would be lost", () => {
    expect(unsavedLockQuestion(false, false, 1)).toBe(
      "1 voice note isn't saved. Lock and lose it?",
    );
    expect(unsavedLockQuestion(false, false, 2)).toBe(
      "2 voice notes aren't saved. Lock and lose them?",
    );
    expect(unsavedLockQuestion(true, false, 0)).toBe(
      "Some text isn't saved. Lock and lose it?",
    );
    expect(unsavedLockQuestion(true, false, 1)).toBe(
      "Some text and 1 voice note aren't saved. Lock and lose them?",
    );
  });
});
