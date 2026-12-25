// Guards a set's wording: a box erased by mistake would lose it without a word.
import { describe, expect, it } from "vitest";

import { oneLine, textToRestore } from "./setBox";

describe("textToRestore", () => {
  const atTap = "What went well?";

  it("saves the tapped text again over a half-erased one", () => {
    const restored = ["", "   "].map((typed) =>
      textToRestore({ typed, atTap, current: "What" }),
    );

    expect(restored).toEqual([atTap, atTap]);
  });

  it("sends nothing when nothing else was saved or waits", () => {
    expect(textToRestore({ typed: "", atTap, current: atTap })).toBeUndefined();
  });

  it("leaves a box with text as it is", () => {
    const typed = "What";

    expect(textToRestore({ typed, atTap, current: typed })).toBeUndefined();
  });

  it("never sends a blank", () => {
    expect(
      textToRestore({ typed: "", atTap: " ", current: "W" }),
    ).toBeUndefined();
  });
});

describe("oneLine", () => {
  it("puts pasted lines on one", () => {
    expect(oneLine("What went\r\nwell\n\ntoday?")).toBe(
      "What went well today?",
    );
  });
});
