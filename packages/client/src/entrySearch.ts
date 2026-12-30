import { noteName, splitNote } from "./notes";

// How many characters show before a match in a long line.
const LEAD = 20;
// "…"
const ELLIPSIS = "\u2026";

type Searchable = { id: string; name: string; body: string | null };
type Answer = { entry_id: string; prompt_text: string; response: string };
// A note's has no entry.
type VoiceText = { entry_id: string | null; transcript: string };
type NoteVoiceText = { note_id: string | null; transcript: string };

/** The line that matched. `source` is the question, or "Voice note"; none for the diary. */
export type FoundLine = { source?: string; text: string };

/** A matching entry. No line when its name is what matched. */
export type SearchResult<T> = { entry: T; line?: FoundLine };

/** A matching note. No line when its name is what matched. */
export type NoteResult = { id: string; name: string; line?: FoundLine };

/** Lowercased, accents stripped: "Café" and "cafe" normalize the same. */
export const normalizeText = (text: string): string => {
  return text
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();
};

// Where in `line` the match starts: folding can change the length.
const matchStart = (line: string, needle: string): number => {
  let folded = "";
  const origin: number[] = [];
  let offset = 0;

  for (const char of line) {
    const plain = normalizeText(char);
    for (let i = 0; i < plain.length; i++) {
      origin.push(offset);
    }
    folded += plain;
    offset += char.length;
  }

  return origin[folded.indexOf(needle)] ?? 0;
};

// Starts a long line shortly before the match, so the match shows.
const cutAround = (line: string, needle: string): string => {
  const start = matchStart(line, needle);
  const before = Array.from(line.slice(0, start));
  if (before.length <= LEAD) return line;

  let lead = before.slice(-LEAD).join("");
  // At a word's start where there is one.
  const space = lead.indexOf(" ");
  if (space !== -1) lead = lead.slice(space + 1);

  return `${ELLIPSIS}${lead}${line.slice(start)}`;
};

const findLine = (text: string, needle: string): string | undefined => {
  const lines = text.split("\n").map((line) => line.trim());
  const found = lines.find((line) => normalizeText(line).includes(needle));

  return found === undefined ? undefined : cutAround(found, needle);
};

// Looks in the name, then the diary, the answers and the voice notes.
const searchEntry = <T extends Searchable>(
  entry: T,
  answers: Answer[],
  voiceTexts: VoiceText[],
  needle: string,
): SearchResult<T> | undefined => {
  if (normalizeText(entry.name).includes(needle)) return { entry };

  const diary = findLine(entry.body ?? "", needle);
  if (diary !== undefined) return { entry, line: { text: diary } };

  for (const answer of answers) {
    if (answer.entry_id !== entry.id) continue;

    const text = findLine(answer.response, needle);
    if (text !== undefined) {
      return { entry, line: { source: answer.prompt_text, text } };
    }
  }

  for (const voice of voiceTexts) {
    if (voice.entry_id !== entry.id) continue;

    const text = findLine(voice.transcript, needle);
    if (text !== undefined) {
      return { entry, line: { source: "Voice note", text } };
    }
  }

  return undefined;
};

/**
 * The entries matching the query, in the order given, each with the first line
 * that matches. A blank query matches none.
 */
export const searchEntries = <T extends Searchable>(
  entries: T[],
  answers: Answer[],
  voiceTexts: VoiceText[],
  query: string,
): SearchResult<T>[] => {
  const needle = normalizeText(query.trim());
  if (needle === "") return [];

  return entries.flatMap((entry) => {
    return searchEntry(entry, answers, voiceTexts, needle) ?? [];
  });
};

/** The notes matching the query, by name, line or what was said in one. */
export const searchNotes = (
  notes: { id: string; text: string }[],
  voiceTexts: NoteVoiceText[],
  query: string,
): NoteResult[] => {
  const needle = normalizeText(query.trim());
  if (needle === "") return [];

  return notes.flatMap(({ id, text }) => {
    const name = noteName(text);
    if (normalizeText(splitNote(text).name).includes(needle)) {
      return { id, name };
    }

    const found = findLine(text, needle);
    if (found !== undefined) return { id, name, line: { text: found } };

    for (const voice of voiceTexts) {
      if (voice.note_id !== id) continue;

      const said = findLine(voice.transcript, needle);
      if (said !== undefined) {
        return { id, name, line: { source: "Voice note", text: said } };
      }
    }

    return [];
  });
};
