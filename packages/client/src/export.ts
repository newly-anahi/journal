import { DateTime } from "luxon";

import {
  api,
  type BucketListItem,
  type Entry,
  type Habit,
  type Mood,
  type PromptResponse,
  type Recording,
  type Task,
  type WeekNote,
} from "./api";
import { isDoneOn } from "./bucketDay";
import {
  formatDisplayDate,
  formatFullDay,
  formatShortWeekday,
  formatWeekTitle,
} from "./dates";
import { doneOn } from "./dayTodos";
import { download } from "./download";
import { messageOf } from "./errors";
import { weekAsked, weekOf } from "./habitWeek";
import { MOODS } from "./mood";
import { oneLine } from "./oneLine";
import { sortBucketItems, sortHabits } from "./sort";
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
 * oldest first, and nothing else: not a full backup.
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

// ============= A day, a week or every page =============

export type ExportRange =
  | { kind: "day"; date: string }
  | { kind: "week"; start: string }
  | { kind: "all" };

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
  bucket: BucketListItem[];
  habits: Habit[];
  notes: WeekNote[];
  today: string;
};

const isBlank = (text: string | null | undefined): boolean => {
  return (text ?? "").trim() === "";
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

// The page's typed name, none when it's the date.
const nameSections = (page: Page): string[] => {
  const isNamed = page.name !== formatDisplayDate(page.entry_date);

  return isNamed ? [`Page name: ${oneLine(page.name)}`] : [];
};

// Everything of one day but its habits, empty when the day holds nothing.
const daySections = (
  data: ExportData,
  date: string,
  level: number,
): string[] => {
  const page = data.pages.find((p) => p.entry_date === date);
  const mood = data.moods.find((m) => m.mood_date === date);
  const done = doneOn(data.tasks, date, data.today);

  const label = MOODS.find((option) => option.level === mood?.level)?.label;
  const todos = done.map((task) => `- ${oneLine(task.text)}`).join("\n");
  const ticked = data.bucket.filter((item) => isDoneOn(item, date));
  const items = sortBucketItems(ticked, date)
    .map((item) => `- ${oneLine(item.text)}`)
    .join("\n");

  return [
    ...(page === undefined ? [] : nameSections(page)),
    ...(label === undefined ? [] : [`Mood: ${label}`]),
    ...(page === undefined ? [] : pageSections(page, level)),
    ...titled(`${"#".repeat(level)} Todos done`, todos === "" ? [] : [todos]),
    ...titled(`${"#".repeat(level)} Bucket list`, items === "" ? [] : [items]),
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

// A week's note under its heading, empty without one.
const noteSections = (data: ExportData, start: string): string[] => {
  const note = data.notes.find((n) => n.week_start === start)?.text;
  const noted = isBlank(note) ? [] : [contain(note!, 2)];

  return titled("## What to change next week", noted);
};

const toWeekBlocks = (data: ExportData, start: string): string[] => {
  const days = weekOf(start).flatMap((date) => {
    const sections = daySections(data, date, 3);
    return titled(`## ${formatFullDay(date)}`, sections);
  });

  const isThisWeek = start === weekStartOf(data.today);
  const rows = weekHabits(sortHabits(data.habits), start, isThisWeek);
  const noted = noteSections(data, start);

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
    ...noted,
  ];
};

// The Sundays of the weeks anything is in, oldest first.
const weeksHeld = (data: ExportData): string[] => {
  const dates = [
    ...data.pages.map((page) => page.entry_date),
    ...data.moods.map((mood) => mood.mood_date),
    ...data.tasks.flatMap((task) => task.done_date ?? []),
    ...data.bucket.flatMap((item) => item.completions.map((c) => c.done_date)),
    ...data.habits.flatMap((habit) => habit.done_dates),
    ...data.notes.map((note) => note.week_start),
  ];

  return [...new Set(dates.map(weekStartOf))].sort();
};

// Each day as its own file has it, oldest first, a week's note after its days.
const toAllBlocks = (data: ExportData): string[] => {
  return weeksHeld(data).flatMap((start) => {
    const days = weekOf(start).flatMap((date) => toDayBlocks(data, date));
    const week = `# ${formatWeekTitle(start)}`;

    return [...days, ...titled(week, noteSections(data, start))];
  });
};

const toBlocks = (data: ExportData, range: ExportRange): string[] => {
  switch (range.kind) {
    case "day":
      return toDayBlocks(data, range.date);
    case "week":
      return toWeekBlocks(data, range.start);
    case "all":
      return toAllBlocks(data);
  }
};

/** The range as markdown that reads alone, null when it holds nothing. */
export const buildExport = (
  data: ExportData,
  range: ExportRange,
): string | null => {
  const blocks = toBlocks(data, range);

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

const loadPages = async (
  isWanted: (date: string) => boolean,
): Promise<Page[]> => {
  const entries = await loadPart("the diary", api.entry.list());
  const wanted = entries.filter((e) => isWanted(e.entry_date));

  return Promise.all(wanted.map(loadPage));
};

const loadData = async (range: ExportRange): Promise<ExportData> => {
  const today = DateTime.now().toISODate();
  const isWanted = (date: string): boolean => {
    switch (range.kind) {
      case "day":
        return date === range.date;
      case "week":
        return weekOf(range.start).includes(date);
      case "all":
        return true;
    }
  };

  const [pages, moods, tasks, bucket, habits, notes] = await Promise.all([
    loadPages(isWanted),
    loadPart("the moods", api.mood.list()),
    loadPart("the todos", api.task.list()),
    loadPart("the bucket list", api.bucketList.list()),
    loadPart("the habits", api.habit.list()),
    range.kind === "day"
      ? []
      : loadPart("the week's note", api.weekNote.list()),
  ]);

  return { pages, moods, tasks, bucket, habits, notes, today };
};

const toFilename = (range: ExportRange, today: string): string => {
  switch (range.kind) {
    case "day":
      return `journal-${range.date}.md`;
    case "week":
      return `journal-week-${range.start}.md`;
    case "all":
      return `journal-export-${today}.md`;
  }
};

/** Saves the range as a file. Resolves to false when there's nothing in it. */
export const downloadExport = async (range: ExportRange): Promise<boolean> => {
  const data = await loadData(range);
  const markdown = buildExport(data, range);
  if (markdown === null) return false;

  const filename = toFilename(range, data.today);
  await download(filename, toMarkdownBlob(markdown));

  return true;
};
