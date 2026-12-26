// Guards a text kept to one line: a paste must not join its words.
import { describe, expect, it } from "vitest";

import { oneLine } from "./oneLine";

describe("oneLine", () => {
  it("puts pasted lines on one", () => {
    expect(oneLine("What went\r\nwell\n\ntoday?")).toBe(
      "What went well today?",
    );
  });
});
