import { describe, expect, it } from "vitest";

import { pickedTimes, scaledSize } from "./photoFile";

describe("scaledSize", () => {
  it("brings the long side down to 2048, never up", () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 2048, height: 1536 });
    expect(scaledSize(3000, 4000)).toEqual({ width: 1536, height: 2048 });
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(scaledSize(10_000, 1)).toEqual({ width: 2048, height: 1 });
  });
});

describe("pickedTimes", () => {
  it("keeps the picker's order, a millisecond apart", () => {
    const from = Date.parse("2026-12-27T10:00:00.999Z");

    expect(pickedTimes(2, from)).toEqual([
      "2026-12-27T10:00:00.999Z",
      "2026-12-27T10:00:01.000Z",
    ]);
  });
});
