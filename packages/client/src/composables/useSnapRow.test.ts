// An off-by-one would show one slide and act on its neighbour.
import { describe, expect, it } from "vitest";

import { slideIndexAt } from "./useSnapRow";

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
