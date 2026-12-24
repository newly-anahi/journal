// Guards what a stored value may become: a bad one read as a level would paint a
// wrong colour with no error.
import { describe, expect, it } from "vitest";
import { parseMood } from "./mood";

describe("parseMood", () => {
  it("reads each of the five levels", () => {
    expect(["1", "2", "3", "4", "5"].map(parseMood)).toEqual([1, 2, 3, 4, 5]);
  });

  it.each(["", "0", "6", "1.0", " 1", "01", "1e0", "Good"])(
    "refuses %j",
    (value) => {
      expect(() => parseMood(value)).toThrow();
    },
  );
});
