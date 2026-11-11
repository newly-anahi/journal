// Guards the pager's URL <-> slide mapping: an off-by-one or an unclamped
// index would land the reader on the wrong question, or on no slide at all.
import { describe, expect, it } from "vitest";
import {
  paramFromSlideIndex,
  slideIndexAt,
  slideIndexFromParam,
} from "./questionPager";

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

describe("slideIndexAt", () => {
  it("rounds a snapped position with a sub-pixel remainder to its slide", () => {
    expect(slideIndexAt(799.6, 400, 5)).toBe(2);
    expect(slideIndexAt(0.4, 400, 5)).toBe(0);
  });

  it("stays in range past the ends and before layout (zero width)", () => {
    expect(slideIndexAt(5000, 400, 5)).toBe(4);
    expect(slideIndexAt(300, 0, 5)).toBe(0);
  });
});
