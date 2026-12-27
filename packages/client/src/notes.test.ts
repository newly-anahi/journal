// Guards a note's name: a wrong one lists it blank, with no error.
import { describe, expect, it } from "vitest";

import { splitNote } from "./notes";

describe("splitNote", () => {
  it("takes the first line that isn't blank as the name", () => {
    expect(splitNote("\n  \n  Films \nAlien\n\nHeat")).toEqual({
      name: "Films",
      rest: "Alien\n\nHeat",
    });
  });

  it("names nothing in a blank note", () => {
    expect(splitNote(" \n\n")).toEqual({ name: "", rest: "" });
  });
});
