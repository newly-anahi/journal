type NoteText = { id: string; text: string };

type StoredNote = NoteText & { updated_at: string };

/**
 * A note's name, its first line that isn't blank, and the lines after that one.
 * Both `""` for a blank note.
 */
export const splitNote = (text: string): { name: string; rest: string } => {
  const lines = text.split(/\r\n|\r|\n/);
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
