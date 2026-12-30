// Guards the search's matching: a missed accent or case fold hides an entry
// from search with no error.
import { describe, expect, it } from "vitest";
import { normalizeText, searchEntries, searchNotes } from "./entrySearch";

const entry = (id: string, name: string, body: string | null = null) => ({
  id,
  name,
  body,
});

describe("searchNotes", () => {
  it("finds a note by its name, or by another line it then gives", () => {
    const notes = [
      { id: "named", text: "\nCafés\ncafe" },
      { id: "line", text: "Films\nThe CAFE one" },
      { id: "none", text: "Rent" },
    ];

    expect(searchNotes(notes, [], " cafe ")).toEqual([
      { id: "named", name: "Cafés" },
      { id: "line", name: "Films", line: { text: "The CAFE one" } },
    ]);
  });
});

describe("searchNotes by voice", () => {
  it("finds a note by what was said in it, one of voice alone too", () => {
    const notes = [
      { id: "spoken", text: "" },
      { id: "other", text: "Rent" },
    ];
    const voiceTexts = [{ note_id: "spoken", transcript: "um, a café" }];

    expect(searchNotes(notes, voiceTexts, "cafe")).toEqual([
      {
        id: "spoken",
        name: "Voice note",
        line: { source: "Voice note", text: "um, a café" },
      },
    ]);
  });
});

describe("searchEntries", () => {
  const entries = [
    entry("named", "Café with Ana", "cafe again"),
    entry("diary", "July 2", "Walked.\nThen a CAFE stop"),
    entry("answered", "July 3"),
    entry("spoken", "July 4"),
  ];
  const answers = [
    { entry_id: "answered", prompt_text: "Where?", response: "the café" },
    { entry_id: "gone", prompt_text: "Where?", response: "cafe" },
  ];
  const voiceTexts = [
    { entry_id: "answered", transcript: "a cafe" },
    { entry_id: "spoken", transcript: "um, cafe" },
  ];

  it("gives each day its first matching line, across case and accents", () => {
    const found = searchEntries(entries, answers, voiceTexts, " cafe ");

    expect(found.map((result) => [result.entry.id, result.line])).toEqual([
      ["named", undefined],
      ["diary", { text: "Then a CAFE stop" }],
      ["answered", { source: "Where?", text: "the café" }],
      ["spoken", { source: "Voice note", text: "um, cafe" }],
    ]);
  });

  it("finds nothing for a blank query", () => {
    expect(searchEntries(entries, answers, voiceTexts, "  ")).toEqual([]);
  });

  it("cuts a long line so the match shows, past accents", () => {
    // Decomposed accents, so folding shortens the line before the match.
    const body = `${"é ".repeat(30).normalize("NFD")}the harbour`;

    const found = searchEntries([entry("long", "x", body)], [], [], "harbour");

    const text = found[0]!.line!.text;
    expect(text.startsWith("\u2026")).toBe(true);
    expect(text.endsWith(" the harbour")).toBe(true);
    expect(text.length).toBeLessThan(35);
  });
});

describe("normalizeText", () => {
  it("folds a precomposed and a decomposed accent to the same text", () => {
    expect(normalizeText("é")).toBe(normalizeText("é"));
    expect(normalizeText("Ñandú")).toBe("nandu");
  });
});
