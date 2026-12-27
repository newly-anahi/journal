// Guards the pager's URL <-> slide mapping: an off-by-one or an unclamped
// index would land the reader on the wrong question, or on no slide at all.
import { describe, expect, it } from "vitest";
import { paramFromSlideIndex, slideIndexFromParam } from "./questionPager";

describe("slideIndexFromParam", () => {
  it("maps the 1-based URL index to the 0-based slide", () => {
    expect(slideIndexFromParam("1", 5)).toBe(0);
    expect(slideIndexFromParam("3", 5)).toBe(2);
  });

  it("clamps an out-of-range index into the pager", () => {
    expect(slideIndexFromParam("99", 5)).toBe(4);
    expect(slideIndexFromParam("0", 5)).toBe(0);
    expect(slideIndexFromParam("-2", 5)).toBe(0);
  });

  it("opens the first slide for a missing or non-numeric index", () => {
    expect(slideIndexFromParam(undefined, 5)).toBe(0);
    expect(slideIndexFromParam("abc", 5)).toBe(0);
  });

  it("round-trips with paramFromSlideIndex", () => {
    expect(slideIndexFromParam(paramFromSlideIndex(3), 5)).toBe(3);
  });
});
