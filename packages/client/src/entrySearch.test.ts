// Guards the search's matching: a missed accent or case fold hides an entry
// from search with no error.
import { describe, expect, it } from "vitest";
import { filterEntries, normalizeText } from "./entrySearch";

const entries = [
  { name: "Café with Ana", body: "We talked for hours" },
  { name: "July 2", body: null },
  { name: "Walk", body: "Passed the CAFE again" },
];

describe("filterEntries", () => {
  it("matches across accents in both directions", () => {
    expect(filterEntries(entries, "cafe")).toHaveLength(2);
    expect(filterEntries(entries, "café")).toHaveLength(2);
  });

  it("matches regardless of case", () => {
    expect(filterEntries(entries, "TALKED")).toEqual([entries[0]]);
  });

  it("returns every entry for an empty or blank query", () => {
    expect(filterEntries(entries, "")).toEqual(entries);
    expect(filterEntries(entries, "   ")).toEqual(entries);
  });

  it("searches names and bodies, and copes with a null body", () => {
    expect(filterEntries(entries, "july")).toEqual([entries[1]]);
    expect(filterEntries(entries, "zzz")).toEqual([]);
  });
});

describe("normalizeText", () => {
  it("folds a precomposed and a decomposed accent to the same text", () => {
    expect(normalizeText("é")).toBe(normalizeText("é"));
    expect(normalizeText("Ñandú")).toBe("nandu");
  });
});
