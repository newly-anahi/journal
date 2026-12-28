type NoteText = { id: string; text: string };

type StoredNote = NoteText & { updated_at: string };

const LINE_BREAK = /\r\n|\r|\n/;

/** A note's text as its screen's two boxes, split at the first line break. */
export type NoteBoxes = { name: string; lineBreak: string; body: string };

export const noteBoxes = (text: string): NoteBoxes => {
  const found = LINE_BREAK.exec(text);
  if (found === null) return { name: text, lineBreak: "", body: "" };

  const name = text.slice(0, found.index);
  const body = text.slice(found.index + found[0].length);
  return { name, lineBreak: found[0], body };
};

/** The text the two boxes make, the reverse of `noteBoxes`. */
export const noteText = ({ name, lineBreak, body }: NoteBoxes): string => {
  // A body needs a break to stand under the name.
  const between = lineBreak === "" && body !== "" ? "\n" : lineBreak;
  return name + between + body;
};

/**
 * A note's name, its first line that isn't blank, and the lines after that one.
 * Both `""` for a blank note.
 */
export const splitNote = (text: string): { name: string; rest: string } => {
  const lines = text.split(LINE_BREAK);
  const at = lines.findIndex((line) => line.trim() !== "");
  if (at === -1) return { name: "", rest: "" };

  return { name: lines[at]!.trim(), rest: lines.slice(at + 1).join("\n") };
};

/** The last changed first, ties by id. */
export const sortNotes = <T extends StoredNote>(notes: T[]): T[] => {
  return [...notes].sort(
    (a, b) =>
      b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id),
  );
};

/**
 * The notes as typed: `typed`, not stored yet, last first, then the rest of
 * `stored`, the last changed first. A blank one is left out.
 */
export const listedNotes = (
  stored: StoredNote[],
  typed: NoteText[],
): NoteText[] => {
  const typedIds = new Set(typed.map((note) => note.id));
  const untouched = sortNotes(stored).filter((note) => !typedIds.has(note.id));
  const notes = [...typed].reverse().concat(untouched);

  return notes.filter((note) => note.text.trim() !== "");
};
