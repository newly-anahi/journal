// Guards the remembered selection: a deleted group's id left in it would be
// sent to the server on Start and fail the whole start.
import { describe, expect, it } from "vitest";
import {
  decodeSelection,
  encodeSelection,
  keepExistingGroups,
} from "./startDaySelection";

describe("keepExistingGroups", () => {
  const groups = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("drops ids with no group and returns the rest in the groups' order", () => {
    expect(keepExistingGroups(["c", "gone", "a"], groups)).toEqual(["a", "c"]);
  });

  it("returns nothing for an empty selection", () => {
    expect(keepExistingGroups([], groups)).toEqual([]);
  });
});

describe("remembered selection string", () => {
  it("round-trips ids, and an empty selection stays empty", () => {
    expect(decodeSelection(encodeSelection(["a", "b"]))).toEqual(["a", "b"]);
    expect(decodeSelection(encodeSelection([]))).toEqual([]);
  });
});
