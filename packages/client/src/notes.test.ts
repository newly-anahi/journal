// Guards a note's name: a wrong one lists it blank, with no error.
// And its two boxes: one that changes the text saves over the note.
import { describe, expect, it } from "vitest";

import { listedNotes, noteBoxes, noteText, splitNote } from "./notes";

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

describe("a note's two boxes", () => {
  it.each([
    "",
    "Films",
    "Films\n",
    "Films\nAlien\n\nHeat\n",
    "Films\r\nAlien\r\nHeat",
    "Films\rAlien",
    "\n",
    "\n\n  \nFilms\nAlien",
    "  Films  \n\n\nAlien  ",
  ])("give %j back as it was", (text) => {
    expect(noteText(noteBoxes(text))).toBe(text);
  });

  it("split at the first line break, a blank first line too", () => {
    expect(noteBoxes("\nFilms")).toEqual({
      name: "",
      lineBreak: "\n",
      body: "Films",
    });
  });

  it("put a first body under the name", () => {
    const typed = { ...noteBoxes("Films"), body: "Alien" };

    expect(noteText(typed)).toBe("Films\nAlien");
  });
});

describe("listedNotes", () => {
  it("lists a blank note only for its voice note", () => {
    const stored = (id: string, has_recording: boolean) => ({
      id,
      text: "",
      has_recording,
      updated_at: "2026-12-27T10:00:00.000Z",
    });
    const notes = [stored("voice", true), stored("empty", false)];

    const listed = listedNotes(notes, [], ["new", "new"]);

    expect(listed.map((note) => note.id)).toEqual(["new", "voice"]);
  });
});
