import { DateTime } from "luxon";

import {
  api,
  type Entry,
  type Habit,
  type Mood,
  type PromptResponse,
  type Recording,
  type Task,
  type WeekNote,
} from "./api";
import {
  formatDisplayDate,
  formatFullDay,
  formatShortWeekday,
  formatWeekTitle,
} from "./dates";
import { download } from "./download";
import { messageOf } from "./errors";
import { weekAsked, weekOf } from "./habitWeek";
import { MOODS } from "./mood";
import { sortHabits } from "./sort";
import { oldestFirst } from "./todoGroups";
import { weekHabits, weekStartOf } from "./weekReview";

// The server only holds ciphertext, so markdown is built here from decrypted
// data and saved as a file.

const slugify = (text: string): string => {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug === "" ? "entry" : slug;
};

const entrySections = (
  entry: Entry,
  responses: PromptResponse[],
  headingLevel: number,
): string[] => {
  const heading = "#".repeat(headingLevel);
  const sections = [
    `${heading} ${entry.name}`,
    `*${formatDisplayDate(entry.entry_date)}*`,
  ];

  if ((entry.body ?? "") !== "") sections.push(entry.body ?? "");

  if (responses.length > 0) {
    sections.push(`${heading}# Prompts`);
    for (const response of responses) {
      sections.push(
        `**${response.prompt_text}**\n\n${response.response ?? "_Not answered_"}`,
      );
    }
  }

  return sections;
};

const entryToMarkdown = (entry: Entry, responses: PromptResponse[]): string => {
  return entrySections(entry, responses, 1).join("\n\n") + "\n";
};

const toMarkdownBlob = (text: string): Blob => {
  return new Blob([text], { type: "text/markdown;charset=utf-8" });
};

export const downloadEntryMarkdown = async (entry: Entry): Promise<void> => {
  const responses = await api.promptResponse.listForEntry(entry.id);

  await download(
    `${entry.entry_date}-${slugify(entry.name)}.md`,
    toMarkdownBlob(entryToMarkdown(entry, responses)),
  );
};

/**
 * One decrypted markdown file with every entry's text and prompt answers,
 * oldest first. Leaves out recordings, tasks, the bucket list and prompt
 * groups, so it is not a full backup.
 */
export const downloadEntriesMarkdown = async (): Promise<void> => {
  const entries = await api.entry.list();
  const oldestFirst = entries.sort((a, b) =>
    a.entry_date.localeCompare(b.entry_date),
  );

  const blocks = await Promise.all(
    oldestFirst.map(async (entry) => {
      const responses = await api.promptResponse.listForEntry(entry.id);
      return entrySections(entry, responses, 1).join("\n\n");
    }),
  );

  const today = DateTime.now().toISODate();
  const markdown = blocks.join("\n\n---\n\n") + "\n";

  await download(`journal-export-${today}.md`, toMarkdownBlob(markdown));
};

// ============= A day or a week =============

export type ExportRange =
  { kind: "day"; date: string } | { kind: "week"; start: string };

type Page = Pick<Entry, "entry_date" | "name" | "body"> & {
  responses: Array<Pick<PromptResponse, "id" | "prompt_text" | "response">>;
  recordings: Array<
    Pick<
      Recording,
      "prompt_response_id" | "duration_ms" | "transcript" | "created_at"
    >
  >;
};

export type ExportData = {
  pages: Page[];
  moods: Mood[];
  tasks: Task[];
  habits: Habit[];
  notes: WeekNote[];
  today: string;
};

const isBlank = (text: string | null | undefined): boolean => {
  return (text ?? "").trim() === "";
};

const oneLine = (text: string): string => {
  return text.replace(/\r\n|[\r\n]/g, " ");
};

/**
 * Typed text that keeps the file's outline: its headings go `level` deeper, a
 * line can't underline the one above into a heading, and a code block closes.
 */
const contain = (text: string, level: number): string => {
  const lines: string[] = [];
  let fence: string | null = null;

  for (const line of text.trim().split(/\r\n|\r|\n/)) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== null) {
      lines.push(line);
      if (mark?.startsWith(fence) && line.trim() === mark) fence = null;
      continue;
    }
    if (mark !== undefined) {
      fence = mark;
      lines.push(line);
      continue;
    }

    const isUnderline = /^ {0,3}(=+|-+)\s*$/.test(line);
    if (isUnderline && !isBlank(lines.at(-1))) lines.push("");

    const deeper = line.replace(
      /^( {0,3})(#{1,6})(?=\s|$)/,
      (_, indent: string, marks: string) =>
        indent + "#".repeat(Math.min(6, marks.length + level)),
    );
    lines.push(deeper);
  }
  if (fence !== null) lines.push(fence);

  return lines.join("\n");
};

const toVoiceNote = (
  recording: Page["recordings"][number],
  level: number,
): string => {
  const { transcript, duration_ms } = recording;
  if (!isBlank(transcript)) {
    return `Voice note: ${contain(transcript!, level)}`;
  }

  const seconds = Math.round(duration_ms / 1000);
  const length =
    seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`;
  return `Voice note, ${length}, not written out`;
};

const titled = (title: string, blocks: string[]): string[] => {
  return blocks.length === 0 ? [] : [title, ...blocks];
};

// What a page holds, its parts under headings `level` deep.
const pageSections = (page: Page, level: number): string[] => {
  const heading = "#".repeat(level);
  const recordings = [...page.recordings].sort((a, b) =>
    (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
  const answerIds = new Set(page.responses.map((r) => r.id));
  const voiceNotesOf = (answerId: string | null) =>
    recordings
      .filter((recording) => {
        const id = recording.prompt_response_id;
        // One whose question isn't listed stays with the diary.
        const under = id !== null && answerIds.has(id) ? id : null;
        return under === answerId;
      })
      .map((recording) => toVoiceNote(recording, level));

  const diary = [
    ...(isBlank(page.body) ? [] : [contain(page.body!, level)]),
    ...voiceNotesOf(null),
  ];
  const questions = page.responses.flatMap((response) => {
    const answer = isBlank(response.response)
      ? []
      : [contain(response.response!, level)];
    const said = [...answer, ...voiceNotesOf(response.id)];

    return titled(`**${oneLine(response.prompt_text)}**`, said);
  });

  return [
    ...titled(`${heading} Diary`, diary),
    ...titled(`${heading} Questions`, questions),
  ];
};

// Everything of one day but its habits, empty when the day holds nothing.
const daySections = (
  data: ExportData,
  date: string,
  level: number,
): string[] => {
  const page = data.pages.find((p) => p.entry_date === date);
  const mood = data.moods.find((m) => m.mood_date === date);
  const done = data.tasks.filter((t) => t.done_date === date).sort(oldestFirst);

  const isNamed =
    page !== undefined && page.name !== formatDisplayDate(page.entry_date);
  const label = MOODS.find((option) => option.level === mood?.level)?.label;
  const todos = done.map((task) => `- ${oneLine(task.text)}`).join("\n");

  return [
    ...(isNamed ? [`Page name: ${oneLine(page.name)}`] : []),
    ...(label === undefined ? [] : [`Mood: ${label}`]),
    ...(page === undefined ? [] : pageSections(page, level)),
    ...titled(`${"#".repeat(level)} Todos done`, todos === "" ? [] : [todos]),
  ];
};

const toDayBlocks = (data: ExportData, date: string): string[] => {
  const sections = daySections(data, date, 2);
  const done = sortHabits(data.habits)
    .filter((habit) => habit.done_dates.includes(date))
    .map((habit) => `- ${oneLine(habit.text)}`);
  const habits = done.length === 0 ? [] : [done.join("\n")];
  const blocks = [...sections, ...titled("## Habits", habits)];

  return titled(`# ${formatFullDay(date)}`, blocks);
};

const toWeekBlocks = (data: ExportData, start: string): string[] => {
  const days = weekOf(start).flatMap((date) => {
    const sections = daySections(data, date, 3);
    return titled(`## ${formatFullDay(date)}`, sections);
  });

  const isThisWeek = start === weekStartOf(data.today);
  const rows = weekHabits(sortHabits(data.habits), start, isThisWeek);
  const note = data.notes.find((n) => n.week_start === start)?.text;
  const noted = isBlank(note) ? [] : [contain(note!, 2)];

  const hasTicks = rows.some((row) => row.days.length > 0);
  if (days.length === 0 && !hasTicks && noted.length === 0) return [];

  const habits = rows.map(({ habit, days: done }) => {
    const names = done.map(formatShortWeekday).join(", ");
    const line = `- ${oneLine(habit.text)}: ${names || "none"}`;
    const asked = weekAsked(habit, start);
    if (asked === undefined) return line;

    const noun = asked === 1 ? "day" : "days";
    return `${line} (${done.length} of ${asked} ${noun})`;
  });

  return [
    `# ${formatWeekTitle(start)}`,
    ...days,
    ...titled("## Habits", habits.length === 0 ? [] : [habits.join("\n")]),
    ...titled("## What to change next week", noted),
  ];
};

/** A day or a week as markdown that reads alone, null when it holds nothing. */
export const buildExport = (
  data: ExportData,
  range: ExportRange,
): string | null => {
  const blocks =
    range.kind === "day"
      ? toDayBlocks(data, range.date)
      : toWeekBlocks(data, range.start);

  return blocks.length === 0 ? null : blocks.join("\n\n") + "\n";
};

// One part that fails to load means no file, and says which.
const loadPart = async <T>(part: string, loading: Promise<T>): Promise<T> => {
  try {
    return await loading;
  } catch (e) {
    throw new Error(`Couldn't load ${part}: ${messageOf(e)}`, { cause: e });
  }
};

const loadPage = async (entry: Entry): Promise<Page> => {
  const [responses, recordings] = await Promise.all([
    loadPart("the answers", api.promptResponse.listForEntry(entry.id)),
    loadPart("the voice notes", api.recording.list(entry.id)),
  ]);

  return { ...entry, responses, recordings };
};

const loadData = async (range: ExportRange): Promise<ExportData> => {
  const dates = range.kind === "day" ? [range.date] : weekOf(range.start);
  const loadPages = async () => {
    const entries = await loadPart("the diary", api.entry.list());
    const inRange = entries.filter((e) => dates.includes(e.entry_date));

    return Promise.all(inRange.map(loadPage));
  };

  const [pages, moods, tasks, habits, notes] = await Promise.all([
    loadPages(),
    loadPart("the moods", api.mood.list()),
    loadPart("the todos", api.task.list()),
    loadPart("the habits", api.habit.list()),
    range.kind === "day"
      ? []
      : loadPart("the week's note", api.weekNote.list()),
  ]);
  const today = DateTime.now().toISODate();

  return { pages, moods, tasks, habits, notes, today };
};

/** Saves a day or a week as a file. Resolves to false when there's nothing in it. */
export const downloadExport = async (range: ExportRange): Promise<boolean> => {
  const markdown = buildExport(await loadData(range), range);
  if (markdown === null) return false;

  const filename =
    range.kind === "day"
      ? `journal-${range.date}.md`
      : `journal-week-${range.start}.md`;
  await download(filename, toMarkdownBlob(markdown));

  return true;
};
