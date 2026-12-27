// A wrong read brings back a hold that ended, or breaks today's screen.
import { describe, expect, it } from "vitest";

import { readHeld, storedHeld, toggled } from "./heldRows";

const TODAY = "2026-12-27";

describe("held rows", () => {
  it("holds several, and lets go of one on a second press", () => {
    const two = toggled(toggled([], "call"), "run");
    expect(two).toEqual(["call", "run"]);

    expect(toggled(two, "call")).toEqual(["run"]);
    expect(readHeld(storedHeld(TODAY, two), TODAY)).toEqual(two);
  });

  it("counts another day's value as none", () => {
    const yesterday = storedHeld("2026-12-26", ["call"]);

    expect(readHeld(yesterday, TODAY)).toEqual([]);
  });

  it.each([
    null,
    "",
    "[{",
    "null",
    '"call"',
    `{"day":"${TODAY}"}`,
    `{"day":"${TODAY}","ids":"call"}`,
    `{"day":"${TODAY}","ids":[1]}`,
  ])("counts %s as none", (value) => {
    expect(readHeld(value, TODAY)).toEqual([]);
  });
});
