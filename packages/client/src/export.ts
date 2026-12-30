import { DateTime } from "luxon";

import {
  api,
  type JournalEvent,
  type BucketListItem,
  type Entry,
  type Habit,
  type Mood,
  type Note,
  type PromptResponse,
  type Recording,
  type Task,
  type WeekNote,
} from "./api";
import { isDoneOn } from "./bucketDay";
import {
  formatDisplayDate,
  formatFullDay,
  formatRange,
  formatShortWeekday,
  formatTimeRange,
  formatWeekdays,
  formatWeekTitle,
} from "./dates";
import { doneOn } from "./dayTodos";
import { download } from "./download";
import { messageOf } from "./errors";
import { weekAsked, weekOf } from "./habitWeek";
import { MOODS } from "./mood";
import { noteName, sortNotes, splitNote } from "./notes";
import {
  type JournalNotification,
  notifiedHabits,
  scheduleOf,
  sortByTime,
} from "./notifications";
import { endAfter } from "./notificationEnd";
import { oneLine } from "./oneLine";
import { sortBucketItems, sortHabits } from "./sort";
import { weekHabits, weekStartOf } from "./weekReview";

// The server only holds ciphertext, so markdown is built here from decrypted
// data and saved as a file.

const toMarkdownBlob = (text: string): Blob => {
  return new Blob([text], { type: "text/markdown;charset=utf-8" });
};

export type ExportRange =
  | { kind: "day"; date: string }
  | { kind: "week"; start: string }
  | { kind: "all" };

/** A week is named by any day of it. Null for a day or week of no real date. */
export const exportRangeOf = (
  kind: ExportRange["kind"],
  date: string,
): ExportRange | null => {
  if (kind === "all") return { kind };
  if (!DateTime.fromFormat(date, "yyyy-MM-dd", { zone: "utc" }).isValid) {
    return null;
  }

  return kind === "day" ? { kind, date } : { kind, start: weekStartOf(date) };
};

type Clip = Pick<
  Recording,
  "prompt_response_id" | "duration_ms" | "transcript" | "created_at"
>;

type NotePage = Pick<Note, "id" | "text" | "updated_at"> & {
  recordings: Clip[];
};

type Page = Pick<Entry, "entry_date" | "name" | "body"> & {
  responses: Array<Pick<PromptResponse, "id" | "prompt_text" | "response">>;
  recordings: Clip[];
  /** How many photos the day has. */
  photos: number;
};

export type ExportData = {
  pages: Page[];
  moods: Mood[];
  tasks: Task[];
  bucket: BucketListItem[];
  habits: Habit[];
  weekNotes: WeekNote[];
  /** Only the export of everything lists them. */
  notes: NotePage[];
  /** Only the export of everything lists them. */
  notifications: JournalNotification[];
  /** Only the export of everything lists them. */
  events: JournalEvent[];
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

const byRecordingTime = (recordings: Clip[]): Clip[] => {
  return [...recordings].sort((a, b) =>
    (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
};

const toVoiceNote = (recording: Clip, level: number): string => {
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
  const recordings = byRecordingTime(page.recordings);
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

// Photos aren't in the file, only how many.
const photoSections = (page: Page): string[] => {
  const noun = page.photos === 1 ? "photo" : "photos";

  return page.photos === 0 ? [] : [`${page.photos} ${noun}, not in this file`];
};

const toTimes = (time: string, minutes: number): string => {
  return formatTimeRange(time, endAfter(time, minutes));
};

const toTodoLine = (task: Task): string => {
  const { text, timing } = task;
  const times =
    timing === null ? "" : `, ${toTimes(timing.time, timing.minutes)}`;

  return `- ${oneLine(text)}${times}`;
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
  const todos = done.map(toTodoLine).join("\n");
  const ticked = data.bucket.filter((item) => isDoneOn(item, date));
  const items = sortBucketItems(ticked, date)
    .map((item) => `- ${oneLine(item.text)}`)
    .join("\n");

  return [
    ...(page === undefined ? [] : nameSections(page)),
    ...(label === undefined ? [] : [`Mood: ${label}`]),
    ...(page === undefined ? [] : photoSections(page)),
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
const weekNoteSections = (data: ExportData, start: string): string[] => {
  const note = data.weekNotes.find((n) => n.week_start === start)?.text;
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
  const noted = weekNoteSections(data, start);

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
    ...data.weekNotes.map((note) => note.week_start),
  ];

  return [...new Set(dates.map(weekStartOf))].sort();
};

const toNotificationLine = (
  notification: JournalNotification,
  habits: Habit[],
): string => {
  const { name, todos, notifies } = notification;
  const held = notifiedHabits(notification, habits);
  const parts = [
    scheduleOf(notification),
    ...(todos ? ["Today's todos"] : []),
    ...held.map((habit) => oneLine(habit.text)),
    ...(notifies ? [] : ["doesn't notify"]),
  ];

  return `- ${oneLine(name)}: ${parts.join(", ")}`;
};

const notificationSections = (data: ExportData): string[] => {
  const lines = sortByTime(data.notifications).map((notification) =>
    toNotificationLine(notification, data.habits),
  );
  const list = lines.length === 0 ? [] : [lines.join("\n")];

  return titled("# Notifications", list);
};

// "Mon, Thu" for a plain weekly one, else how often.
const repeatText = (repeat: NonNullable<JournalEvent["repeat"]>): string => {
  const { every, unit, days } = repeat;
  const often = every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`;
  if (days === null) return often;

  return every === 1
    ? formatWeekdays(days)
    : `${often} (${formatWeekdays(days)})`;
};

// The days an event falls on: once, several, or on a repeat.
const eventDays = (event: JournalEvent): string => {
  const { start_date, end_date, repeat, until_date, skipped_dates } = event;
  const start = formatFullDay(start_date);
  if (repeat === null) {
    return end_date === null
      ? start
      : formatRange(start, formatFullDay(end_date));
  }
  const until =
    until_date === null ? "" : ` until ${formatFullDay(until_date)}`;
  const skipped = [...skipped_dates].sort().map(formatFullDay).join(", ");
  const except = skipped === "" ? "" : ` except ${skipped}`;

  return `${repeatText(repeat)} from ${start}${until}${except}`;
};

const toEventLine = (event: JournalEvent): string => {
  const { name, time, minutes, notify_minutes } = event;
  const isTimed = time !== null && minutes !== null;
  const times = isTimed ? toTimes(time, minutes) : "all day";
  const off = isTimed && notify_minutes === null ? ", doesn't notify" : "";

  const line = `- ${oneLine(name)}: ${eventDays(event)}, ${times}${off}`;

  return [line, ...eventDetails(event)].join("\n");
};

// Under its line. A description's later lines stay inside its item.
const eventDetails = (event: JournalEvent): string[] => {
  const { location, description } = event;
  const place = isBlank(location)
    ? []
    : [`  - Location: ${oneLine(location!)}`];
  if (isBlank(description)) return place;

  const inside = contain(description!, 2).replace(/\n(?=.)/g, "\n    ");
  return [...place, `  - Description: ${inside}`];
};

// In the server's order: by first day and time.
const eventSections = (data: ExportData): string[] => {
  const lines = data.events.map(toEventLine);
  const list = lines.length === 0 ? [] : [lines.join("\n")];

  return titled("# Events", list);
};

// Each note under its name, the last changed first.
const noteSections = (data: ExportData): string[] => {
  const blocks = sortNotes(data.notes).flatMap((note) => {
    const { name, rest } = splitNote(note.text);
    const said = byRecordingTime(note.recordings).map((recording) =>
      toVoiceNote(recording, 2),
    );
    if (name === "" && said.length === 0) return [];

    const body = isBlank(rest) ? [] : [contain(rest, 2)];
    return [`## ${noteName(note.text)}`, ...body, ...said];
  });

  return titled("# Notes", blocks);
};

// Each day as its own file has it, oldest first, a week's note after its days.
const toAllBlocks = (data: ExportData): string[] => {
  const dated = weeksHeld(data).flatMap((start) => {
    const days = weekOf(start).flatMap((date) => toDayBlocks(data, date));
    const week = `# ${formatWeekTitle(start)}`;

    return [...days, ...titled(week, weekNoteSections(data, start))];
  });

  return [
    ...dated,
    ...noteSections(data),
    ...notificationSections(data),
    ...eventSections(data),
  ];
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
  const [responses, recordings, photos] = await Promise.all([
    loadPart("the answers", api.promptResponse.listForEntry(entry.id)),
    loadPart("the voice notes", api.recording.list(entry.id)),
    loadPart("the photos", api.photo.list(entry.id)),
  ]);

  return { ...entry, responses, recordings, photos: photos.length };
};

const loadPages = async (
  isWanted: (date: string) => boolean,
): Promise<Page[]> => {
  const entries = await loadPart("the diary", api.entry.list());
  const wanted = entries.filter((e) => isWanted(e.entry_date));

  return Promise.all(wanted.map(loadPage));
};

const loadNotePage = async (note: Note): Promise<NotePage> => {
  const recordings = note.has_recording
    ? await loadPart("the voice notes", api.recording.listForNote(note.id))
    : [];

  return { ...note, recordings };
};

const loadNotePages = async (): Promise<NotePage[]> => {
  const notes = await loadPart("the notes", api.notes.list());

  return Promise.all(notes.map(loadNotePage));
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

  const [
    pages,
    moods,
    tasks,
    bucket,
    habits,
    weekNotes,
    notes,
    notifications,
    events,
  ] = await Promise.all([
    loadPages(isWanted),
    loadPart("the moods", api.mood.list()),
    loadPart("the todos", api.task.list()),
    loadPart("the bucket list", api.bucketList.list()),
    loadPart("the habits", api.habit.list()),
    range.kind === "day"
      ? []
      : loadPart("the week's note", api.weekNote.list()),
    range.kind === "all" ? loadNotePages() : [],
    range.kind === "all"
      ? loadPart("the notifications", api.notification.list())
      : [],
    range.kind === "all" ? loadPart("the events", api.events.list()) : [],
  ]);

  return {
    pages,
    moods,
    tasks,
    bucket,
    habits,
    weekNotes,
    notes,
    notifications,
    events,
    today,
  };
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
