import { hc } from "hono/client";
import type { InferRequestType, InferResponseType } from "hono/client";
import { DateTime } from "luxon";

import {
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  type Dek,
} from "@journal/common";
import type { AppType } from "@journal/server";

import {
  type ChecklistItem,
  parseChecklist,
  serializeChecklist,
} from "./checklist";
import {
  countRequest,
  markReachable,
  markUnreachable,
  UNREACHABLE_MESSAGE,
} from "./connection";
import { formatDisplayDate } from "./dates";
import { weekOf } from "./habitWeek";
import { getDek } from "./keyStore";
import { parseMood, type MoodLevel } from "./mood";
import type { JournalNotification, NotificationFields } from "./notifications";
import { photoBlob } from "./photoFile";
import { sortByName } from "./sort";

const HEALTH_TIMEOUT_MS = 5000;
const REPLY_TIMEOUT_MS = 15_000;
// A whole list's, long enough for a slow download.
const LIST_TIMEOUT_MS = 60_000;
// A file's limit, either way: this, plus a second per this many bytes.
const TRANSFER_TIMEOUT_MS = 30_000;
const TRANSFER_BYTES_PER_SECOND = 50_000;
// The server's largest photo, for a reply that states no size.
const MAX_PHOTO_BYTES = 50 * 1024 * 1024;

// Typed RPC client; types come from the server's AppType (type-only import).
// A 401 from any route but /api/auth/* means the session is gone.
// Handler is injected: importing the router here would be a cycle.
let onUnauthorized: () => void = () => {};

export const setUnauthorizedHandler = (handler: () => void): void => {
  onUnauthorized = handler;
};

// Gives up on a reply that doesn't start in time. Not on a POST: the server may
// have saved it, and sending it again would add it twice. A POST that is safe to
// give up on passes `giveUpAfter`.
const fetchWithReplyLimit: typeof fetch = async (input, init) => {
  if (init?.method === "POST") return fetch(input, init);

  const limit = new AbortController();
  // Cleared with the reply's headers, so a long download isn't cut.
  const timer = setTimeout(() => limit.abort(), REPLY_TIMEOUT_MS);
  const signal = init?.signal
    ? AbortSignal.any([init.signal, limit.signal])
    : limit.signal;

  try {
    return await fetch(input, { ...init, signal });
  } finally {
    clearTimeout(timer);
  }
};

// Request options that abort it after `ms`, a reply's body included.
const giveUpAfter = (ms: number) => {
  const limit = new AbortController();
  setTimeout(() => limit.abort(), ms);

  return { init: { signal: limit.signal } };
};

const transferLimitMs = (bytes: number): number => {
  return TRANSFER_TIMEOUT_MS + (bytes / TRANSFER_BYTES_PER_SECOND) * 1000;
};

// Rejects only when no response came back at all.
const fetchOrMarkUnreachable: typeof fetch = async (input, init) => {
  try {
    const res = await countRequest(fetchWithReplyLimit(input, init));
    markReachable();
    return res;
  } catch (e) {
    markUnreachable();
    throw new Error(UNREACHABLE_MESSAGE, { cause: e });
  }
};

const fetchWithUnauthorizedHandler: typeof fetch = async (input, init) => {
  const res = await fetchOrMarkUnreachable(input, init);
  const isAuthRoute = new URL(res.url).pathname.startsWith("/api/auth/");
  if (res.status === 401 && !isAuthRoute) onUnauthorized();
  return res;
};

// The server's error handler always sends `{ error: string }`; anything else
// (a proxy page, a dropped body) falls back to the status.
const errorMessage = async (res: Response): Promise<string> => {
  try {
    const body: unknown = await res.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
    ) {
      return body.error;
    }
  } catch {
    // Not JSON: use the status.
  }
  return `Request failed (${res.status})`;
};

/** Resolves to the response when it succeeded; otherwise throws the server's `{ error }` message, or `Request failed (<status>)`, with the reply's `status`. */
async function ok<R extends Response>(
  pending: R | Promise<R>,
): Promise<Exclude<R, { ok: false }>> {
  const res = await pending;
  if (!res.ok) {
    const error = new Error(await errorMessage(res));
    throw Object.assign(error, { status: res.status });
  }
  return res as Exclude<R, { ok: false }>;
}

const client = hc<AppType>("/", { fetch: fetchWithUnauthorizedHandler }).api;

export type AuthStatus = InferResponseType<typeof client.auth.status.$get>;
type SetupBody = InferRequestType<typeof client.auth.setup.$post>["json"];

export type Entry = InferResponseType<typeof client.entries.$get>[number];

type CreateEntryBody = Omit<
  InferRequestType<typeof client.entries.$post>["json"],
  "name"
> & {
  /** Defaults to the formatted date: the server can't, it only sees ciphertext. */
  name?: string;
};

const entryById = client.entries[":id"];
export type UpdateEntryBody = InferRequestType<typeof entryById.$patch>["json"];

const entryPromptGroups = entryById["prompt-groups"];
type AddPromptGroupBody = InferRequestType<
  typeof entryPromptGroups.$post
>["json"];

const entryPromptResponses = entryById["prompt-responses"];
type CreatePromptResponseBody = InferRequestType<
  typeof entryPromptResponses.$post
>["json"];

export type PromptGroup = InferResponseType<
  (typeof client)["prompt-groups"]["$get"]
>[number];
type CreatePromptGroupBody = InferRequestType<
  (typeof client)["prompt-groups"]["$post"]
>["json"];
const promptGroupById = client["prompt-groups"][":id"];
type UpdatePromptGroupBody = InferRequestType<
  typeof promptGroupById.$patch
>["json"];

export type Prompt = InferResponseType<typeof client.prompts.$get>[number];
type CreatePromptBody = InferRequestType<typeof client.prompts.$post>["json"];
const promptById = client.prompts[":id"];
type UpdatePromptBody = InferRequestType<typeof promptById.$patch>["json"];

// Status 200 named: the param validator adds a 400 body to the inferred union.
export type PromptResponse = InferResponseType<
  typeof entryPromptResponses.$get,
  200
>[number];
const promptResponseById = client["prompt-responses"][":id"];
export type AnsweredPromptResponse = InferResponseType<
  (typeof client)["prompt-responses"]["$get"]
>[number];
type UpdatePromptResponseBody = InferRequestType<
  typeof promptResponseById.$patch
>["json"];

const entryRecordings = entryById.recordings;
// Status 200 named: the param validator adds a 400 body to the inferred union.
export type Recording = InferResponseType<
  typeof entryRecordings.$get,
  200
>[number];
const recordingById = client.recordings[":id"];
const entryPhotos = entryById.photos;
export type Photo = InferResponseType<typeof entryPhotos.$get, 200>[number];
const photoById = client.photos[":id"];
/** A photo as picked on this device, before the server has it. */
export type NewPhoto = { id: string; blob: Blob; pickedAt: string };
/** A voice note as recorded on this device, before the server has it. */
export type NewRecording = {
  id: string;
  blob: Blob;
  mimeType: string;
  durationMs: number;
  recordedAt: string;
};
export type Transcript = InferResponseType<
  typeof client.recordings.transcripts.$get
>[number];

// A checklist crosses the wire as one encrypted string, a list past this file.
type WithChecklist<T> = Omit<T, "checklist"> & { checklist?: ChecklistItem[] };

type TaskRow = InferResponseType<typeof client.tasks.$get>[number];
// Without `notifies`, sent for an app from before the update.
type Timing = Omit<NonNullable<TaskRow["timing"]>, "notifies">;
export type Task = Omit<TaskRow, "checklist" | "timing"> & {
  checklist: ChecklistItem[];
  timing: Timing | null;
};
export type CreateTaskBody = WithChecklist<
  InferRequestType<typeof client.tasks.$post>["json"]
>;
const taskById = client.tasks[":id"];
export type UpdateTaskBody = Omit<
  WithChecklist<InferRequestType<typeof taskById.$patch>["json"]>,
  "next_checklist"
> & { next_checklist?: ChecklistItem[] };

export type Lesson = InferResponseType<typeof client.lessons.$get>[number];
export type CreateLessonBody = InferRequestType<
  typeof client.lessons.$post
>["json"];
const lessonById = client.lessons[":id"];
export type UpdateLessonBody = InferRequestType<
  typeof lessonById.$patch
>["json"];

export type Note = InferResponseType<typeof client.notes.$get>[number];
const noteById = client.notes[":id"];

type EventRow = InferResponseType<typeof client.events.$get>[number];
// Not `Event`, which the browser has.
// Without what's sent for an app from before the update.
export type JournalEvent = Omit<EventRow, "habit_id" | "notifies" | "days">;
const eventById = client.events[":id"];
export type SaveEventBody = InferRequestType<typeof eventById.$put>["json"];

export type BucketListItem = InferResponseType<
  (typeof client)["bucket-list"]["$get"]
>[number];
export type CreateBucketListItemBody = InferRequestType<
  (typeof client)["bucket-list"]["$post"]
>["json"];
const bucketListItemById = client["bucket-list"][":id"];
export type UpdateBucketListItemBody = InferRequestType<
  typeof bucketListItemById.$patch
>["json"];
const bucketListCompletions = bucketListItemById.completions;
export type BucketListCompletion = BucketListItem["completions"][number];
type CreateCompletionBody = InferRequestType<
  typeof bucketListCompletions.$post
>["json"];
const bucketListCompletionById = client["bucket-list-completions"][":id"];

export type Habit = InferResponseType<typeof client.habits.$get>[number];
// `week_start` is added here, from the device's today.
export type CreateHabitBody = Omit<
  InferRequestType<typeof client.habits.$post>["json"],
  "week_start"
>;
const habitById = client.habits[":id"];
export type UpdateHabitBody = Omit<
  InferRequestType<typeof habitById.$patch>["json"],
  "week_start"
>;
const habitCompletion = habitById.completions[":date"];

type MoodRow = InferResponseType<typeof client.moods.$get>[number];
export type Mood = { mood_date: string; level: MoodLevel };

type Week = InferResponseType<typeof client.weeks.$get>[number];
export type WeekNote = { week_start: string; text: string };
const weekByStart = client.weeks[":start_date"];

// ============= Weeks =============

// The week opened since the page loaded.
let openedWeek: string | undefined;

const thisWeek = (): string => {
  return weekOf(DateTime.now().toISODate())[0]!;
};

// Gives the server's week its habits, once per week and page load.
// A clock in another week is refused, which must not stop the habits.
const openThisWeek = async (): Promise<void> => {
  const start = thisWeek();
  if (start === openedWeek) return;

  try {
    await ok(weekByStart.$put({ param: { start_date: start } }));
    openedWeek = start;
  } catch (e) {
    const status = e instanceof Error && "status" in e ? e.status : undefined;
    if (status !== 400) throw e;
  }
};

// ============= Encryption =============

// Free-text columns are encrypted on write and decrypted on read, so everything past `api` sees plaintext.
// The DEK comes from IndexedDB once and stays in memory; locking reloads the page, which drops it.
let cachedDek: Dek | undefined;

const requireDek = async (): Promise<Dek> => {
  cachedDek ??= await getDek();
  if (cachedDek === undefined) throw new Error("Journal is locked");
  return cachedDek;
};

const encrypt = async (plaintext: string): Promise<string> => {
  return encryptText(await requireDek(), plaintext);
};

const decrypt = async (value: string): Promise<string> => {
  return decryptText(await requireDek(), value);
};

// null and undefined pass through: a nullable column is never encrypted as null.
const encryptOptional = async (
  plaintext: string | null | undefined,
): Promise<string | null | undefined> => {
  return plaintext == null ? plaintext : encrypt(plaintext);
};

const decryptNullable = async (
  value: string | null,
): Promise<string | null> => {
  return value === null ? null : decrypt(value);
};

const decryptEntry = async (entry: Entry): Promise<Entry> => {
  return {
    ...entry,
    name: await decrypt(entry.name),
    body: await decryptNullable(entry.body),
  };
};

const decryptPromptResponse = async (
  response: PromptResponse,
): Promise<PromptResponse> => {
  return {
    ...response,
    prompt_text: await decrypt(response.prompt_text),
    response: await decryptNullable(response.response),
  };
};

const decryptPromptGroup = async (group: PromptGroup): Promise<PromptGroup> => {
  return {
    ...group,
    name: await decrypt(group.name),
    description: await decryptNullable(group.description),
  };
};

const decryptPrompt = async (prompt: Prompt): Promise<Prompt> => {
  return { ...prompt, text: await decrypt(prompt.text) };
};

const decryptAnsweredPromptResponse = async (
  answered: AnsweredPromptResponse,
): Promise<AnsweredPromptResponse> => {
  return {
    ...answered,
    prompt_text: await decrypt(answered.prompt_text),
    response: await decrypt(answered.response),
  };
};

const decryptTranscript = async (row: Transcript): Promise<Transcript> => {
  return { ...row, transcript: await decrypt(row.transcript) };
};

// An empty list is stored as none.
const encryptChecklist = async (
  items: ChecklistItem[] | undefined,
): Promise<string | null | undefined> => {
  if (items === undefined) return undefined;

  return items.length === 0 ? null : encrypt(serializeChecklist(items));
};

const decryptChecklist = async (
  value: string | null,
): Promise<ChecklistItem[]> => {
  return value === null ? [] : parseChecklist(await decrypt(value));
};

// Field by field, so nothing more of the row's comes along.
const toTiming = (timing: TaskRow["timing"]): Timing | null => {
  if (timing === null) return null;
  const { time, minutes, notify_minutes } = timing;

  return { time, minutes, notify_minutes };
};

const decryptTask = async (task: TaskRow): Promise<Task> => {
  return {
    ...task,
    timing: toTiming(task.timing),
    text: await decrypt(task.text),
    description: await decryptNullable(task.description),
    location: await decryptNullable(task.location),
    checklist: await decryptChecklist(task.checklist),
  };
};

const decryptHabit = async (habit: Habit): Promise<Habit> => {
  return {
    ...habit,
    text: await decrypt(habit.text),
    minimum: await decryptNullable(habit.minimum),
  };
};

const notificationById = client.notifications[":id"];
type NotificationRow = InferResponseType<typeof notificationById.$patch, 200>;

const decryptNotification = async (
  row: NotificationRow,
): Promise<JournalNotification> => {
  const { habit_ids: habitIds, name, ...rest } = row;

  return { ...rest, name: await decrypt(name), habitIds };
};

const decryptMood = async (row: MoodRow): Promise<Mood> => {
  const value = await decrypt(row.value);
  return { mood_date: row.mood_date, level: parseMood(value) };
};

const decryptWeekNote = async (week: {
  start_date: string;
  note: string;
}): Promise<WeekNote> => {
  return { week_start: week.start_date, text: await decrypt(week.note) };
};

const decryptBucketListItem = async (
  item: BucketListItem,
): Promise<BucketListItem> => {
  return {
    ...item,
    text: await decrypt(item.text),
    description: await decryptNullable(item.description),
    location: await decryptNullable(item.location),
  };
};

const decryptLesson = async (lesson: Lesson): Promise<Lesson> => {
  return { ...lesson, text: await decrypt(lesson.text) };
};

const decryptNote = async (note: Note): Promise<Note> => {
  return { ...note, text: await decrypt(note.text) };
};

const decryptEvent = async (row: EventRow): Promise<JournalEvent> => {
  return {
    id: row.id,
    number: row.number,
    name: await decrypt(row.name),
    description: await decryptNullable(row.description),
    location: await decryptNullable(row.location),
    start_date: row.start_date,
    end_date: row.end_date,
    time: row.time,
    minutes: row.minutes,
    notify_minutes: row.notify_minutes,
    repeat: row.repeat,
    until_date: row.until_date,
    skipped_dates: row.skipped_dates,
  };
};

const decryptRecording = async (recording: Recording): Promise<Recording> => {
  return {
    ...recording,
    transcript: await decryptNullable(recording.transcript),
  };
};

// A clip as both upload routes take it, and how long to wait for one.
const toClipUpload = async (clip: NewRecording) => {
  const { id, blob, mimeType, durationMs, recordedAt } = clip;
  const dek = await requireDek();
  const plaintext = new Uint8Array(await blob.arrayBuffer());
  const encrypted = await encryptBytes(dek, plaintext);
  const audio = new File([encrypted], "recording", {
    type: "application/octet-stream",
  });
  const form = {
    id,
    recorded_at: recordedAt,
    audio,
    mime_type: mimeType,
    duration_ms: String(Math.round(durationMs)),
  };

  return { form, limit: giveUpAfter(transferLimitMs(audio.size)) };
};

const decryptAll = async <T, R>(
  rows: T[],
  decryptRow: (row: T) => Promise<R>,
): Promise<R[]> => {
  return Promise.all(rows.map(decryptRow));
};

const defaultEntryName = (entryDate: string): string => {
  return formatDisplayDate(entryDate);
};

export const api = {
  /** Rejects when the server doesn't answer OK within a few seconds. */
  health: async (): Promise<void> => {
    const signal = AbortSignal.timeout(HEALTH_TIMEOUT_MS);
    await ok(client.health.$get({}, { init: { signal } }));
  },

  auth: {
    status: async (): Promise<AuthStatus> => {
      const res = await ok(client.auth.status.$get());
      return res.json();
    },

    salt: async (): Promise<string> => {
      const res = await ok(client.auth.salt.$get());
      const body = await res.json();
      return body.salt;
    },

    setup: async (body: SetupBody): Promise<void> => {
      const res = await client.auth.setup.$post({ json: body });
      // The 409 comes from the server's error handler, which has no typed body.
      const status: number = res.status;
      if (status === 409) throw new Error("This journal is already set up");
      await ok(res);
    },

    // Resolves to the wrapped DEK, or null when the key doesn't match.
    login: async (authKey: string): Promise<string | null> => {
      const res = await client.auth.login.$post({ json: { authKey } });
      if (res.status === 401) return null;

      const okRes = await ok(res);
      const body = await okRes.json();
      return body.wrappedDek;
    },

    /** Rejects when the server doesn't answer within a few seconds. */
    logout: async (): Promise<void> => {
      const limit = giveUpAfter(HEALTH_TIMEOUT_MS);
      await ok(client.auth.logout.$post({}, limit));
    },
  },

  entry: {
    list: async (): Promise<Entry[]> => {
      const res = await ok(client.entries.$get());
      const rows = await res.json();
      return decryptAll(rows, decryptEntry);
    },

    create: async (body: CreateEntryBody): Promise<Entry> => {
      const name = await encrypt(
        body.name ?? defaultEntryName(body.entry_date),
      );
      const entryBody = await encryptOptional(body.body);

      // Safe to send again: a date that has an entry returns it.
      const res = await ok(
        client.entries.$post(
          { json: { ...body, name, body: entryBody } },
          giveUpAfter(REPLY_TIMEOUT_MS),
        ),
      );
      const row = await res.json();
      return decryptEntry(row);
    },

    update: async (id: string, body: UpdateEntryBody): Promise<Entry> => {
      // Only the fields sent change.
      const name =
        body.name === undefined ? undefined : await encrypt(body.name);
      const entryBody = await encryptOptional(body.body);

      const res = await ok(
        entryById.$patch({
          param: { id },
          json: { ...body, name, body: entryBody },
        }),
      );
      const row = await res.json();
      return decryptEntry(row);
    },

    addPromptGroup: async (
      id: string,
      body: AddPromptGroupBody,
    ): Promise<PromptResponse[]> => {
      // Safe to send again: a set the day has returns its rows.
      const res = await ok(
        entryPromptGroups.$post(
          { param: { id }, json: body },
          giveUpAfter(REPLY_TIMEOUT_MS),
        ),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptPromptResponse);
    },
  },

  promptGroup: {
    list: async (): Promise<PromptGroup[]> => {
      const res = await ok(
        client["prompt-groups"].$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      const groups = await decryptAll(rows, decryptPromptGroup);
      return sortByName(groups);
    },

    create: async (body: CreatePromptGroupBody): Promise<PromptGroup> => {
      const name = await encrypt(body.name);
      const description = await encryptOptional(body.description);

      // With an id it's safe to send again. Without one it would add twice.
      const options =
        body.id === undefined ? undefined : giveUpAfter(REPLY_TIMEOUT_MS);

      const res = await ok(
        client["prompt-groups"].$post(
          { json: { id: body.id, name, description, days: body.days } },
          options,
        ),
      );
      const row = await res.json();
      return decryptPromptGroup(row);
    },

    update: async (
      id: string,
      body: UpdatePromptGroupBody,
    ): Promise<PromptGroup> => {
      const name =
        body.name === undefined ? undefined : await encrypt(body.name);

      const res = await ok(
        promptGroupById.$patch({ param: { id }, json: { ...body, name } }),
      );
      const row = await res.json();
      return decryptPromptGroup(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(promptGroupById.$delete({ param: { id } }));
    },
  },

  prompt: {
    list: async (): Promise<Prompt[]> => {
      const res = await ok(
        client.prompts.$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptPrompt);
    },

    create: async (body: CreatePromptBody): Promise<Prompt> => {
      const text = await encrypt(body.text);

      // With an id it's safe to send again. Without one it would add twice.
      const options =
        body.id === undefined ? undefined : giveUpAfter(REPLY_TIMEOUT_MS);

      const res = await ok(
        client.prompts.$post({ json: { ...body, text } }, options),
      );
      const row = await res.json();
      return decryptPrompt(row);
    },

    update: async (id: string, body: UpdatePromptBody): Promise<Prompt> => {
      const text = await encrypt(body.text);

      const res = await ok(
        promptById.$patch({ param: { id }, json: { text } }),
      );
      const row = await res.json();
      return decryptPrompt(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(promptById.$delete({ param: { id } }));
    },
  },

  promptResponse: {
    listForEntry: async (entryId: string): Promise<PromptResponse[]> => {
      const res = await ok(
        entryPromptResponses.$get(
          { param: { id: entryId } },
          giveUpAfter(LIST_TIMEOUT_MS),
        ),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptPromptResponse);
    },

    /** Every response that has an answer, across entries. */
    listAnswered: async (): Promise<AnsweredPromptResponse[]> => {
      const res = await ok(client["prompt-responses"].$get());
      const rows = await res.json();
      return decryptAll(rows, decryptAnsweredPromptResponse);
    },

    // A one-off prompt typed directly onto an entry.
    create: async (
      entryId: string,
      body: CreatePromptResponseBody,
    ): Promise<PromptResponse> => {
      const promptText = await encrypt(body.prompt_text);

      const res = await ok(
        entryPromptResponses.$post({
          param: { id: entryId },
          json: { ...body, prompt_text: promptText },
        }),
      );
      const row = await res.json();
      return decryptPromptResponse(row);
    },

    update: async (
      id: string,
      body: UpdatePromptResponseBody,
    ): Promise<PromptResponse> => {
      const response = await encryptOptional(body.response);

      const res = await ok(
        promptResponseById.$patch({
          param: { id },
          json: { response: response ?? null },
        }),
      );
      const row = await res.json();
      return decryptPromptResponse(row);
    },
  },

  // The server holds only ciphertext audio. The mime type and duration are
  // plaintext columns, so they pass through as sent.
  recording: {
    list: async (entryId: string): Promise<Recording[]> => {
      const res = await ok(
        entryRecordings.$get(
          { param: { id: entryId } },
          giveUpAfter(LIST_TIMEOUT_MS),
        ),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptRecording);
    },

    /** Every recording that has a text, across entries. */
    listTranscripts: async (): Promise<Transcript[]> => {
      const res = await ok(client.recordings.transcripts.$get());
      const rows = await res.json();
      return decryptAll(rows, decryptTranscript);
    },

    listForNote: async (noteId: string): Promise<Recording[]> => {
      const res = await ok(
        noteById.recordings.$get(
          { param: { id: noteId } },
          giveUpAfter(LIST_TIMEOUT_MS),
        ),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptRecording);
    },

    // Safe to send again: the server keeps one recording per clip id.
    upload: async (
      entryId: string,
      clip: NewRecording,
      promptResponseId?: string,
    ): Promise<Recording> => {
      const { form, limit } = await toClipUpload(clip);
      const res = await ok(
        entryRecordings.$post(
          {
            param: { id: entryId },
            form: {
              ...form,
              // Omitted = a recording of the entry's journal body.
              ...(promptResponseId === undefined
                ? {}
                : { prompt_response_id: promptResponseId }),
            },
          },
          limit,
        ),
      );
      return res.json();
    },

    // As `upload`. A note the server doesn't have is made, with no text.
    uploadToNote: async (
      noteId: string,
      clip: NewRecording,
    ): Promise<Recording> => {
      const { form, limit } = await toClipUpload(clip);
      const res = await ok(
        noteById.recordings.$post(
          {
            param: { id: noteId },
            form: { ...form, note_text: await encrypt("") },
          },
          limit,
        ),
      );
      return res.json();
    },

    // Takes the row's mime type because the server only stores ciphertext:
    // the decrypted bytes need it to become a playable Blob.
    audio: async (id: string, mimeType: string): Promise<Blob> => {
      const res = await ok(recordingById.audio.$get({ param: { id } }));

      const dek = await requireDek();
      const encrypted = new Uint8Array(await res.arrayBuffer());
      const decrypted = await decryptBytes(dek, encrypted);
      return new Blob([decrypted], { type: mimeType });
    },

    // null removes the text.
    setTranscript: async (
      id: string,
      transcript: string | null,
    ): Promise<Recording> => {
      const encrypted = transcript === null ? null : await encrypt(transcript);

      const res = await ok(
        recordingById.$patch({
          param: { id },
          json: { transcript: encrypted },
        }),
      );
      const row = await res.json();
      return decryptRecording(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(recordingById.$delete({ param: { id } }));
    },
  },

  // Each photo is the picked file, which the server holds only as ciphertext.
  photo: {
    list: async (entryId: string): Promise<Photo[]> => {
      const res = await ok(
        entryPhotos.$get(
          { param: { id: entryId } },
          giveUpAfter(LIST_TIMEOUT_MS),
        ),
      );
      return res.json();
    },

    // Safe to send again: the server keeps one photo per id.
    upload: async (entryId: string, photo: NewPhoto): Promise<Photo> => {
      const { id, blob, pickedAt } = photo;
      const dek = await requireDek();
      const plaintext = new Uint8Array(await blob.arrayBuffer());
      const encrypted = await encryptBytes(dek, plaintext);
      const file = new File([encrypted], "photo", {
        type: "application/octet-stream",
      });

      const res = await ok(
        entryPhotos.$post(
          {
            param: { id: entryId },
            form: { id, picked_at: pickedAt, photo: file },
          },
          giveUpAfter(transferLimitMs(file.size)),
        ),
      );
      return res.json();
    },

    image: async (id: string): Promise<Blob> => {
      const limit = new AbortController();
      const reply = await photoById.image.$get(
        { param: { id } },
        { init: { signal: limit.signal } },
      );
      // The body's limit goes by its size, known once the reply starts.
      const stated = reply.headers.get("Content-Length");
      const size = stated === null ? MAX_PHOTO_BYTES : Number(stated);
      setTimeout(() => limit.abort(), transferLimitMs(size));
      const res = await ok(reply);

      const dek = await requireDek();
      const encrypted = new Uint8Array(await res.arrayBuffer());
      const decrypted = await decryptBytes(dek, encrypted);
      return photoBlob(decrypted);
    },

    remove: async (id: string): Promise<void> => {
      await ok(photoById.$delete({ param: { id } }));
    },
  },

  notification: {
    list: async (): Promise<JournalNotification[]> => {
      // Limits the body too: a stalled one would hold the alarms back.
      const res = await ok(
        client.notifications.$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptNotification);
    },

    // Safe to send again: the server keeps one per id, its number unchanged.
    create: async (
      id: string,
      fields: NotificationFields,
    ): Promise<JournalNotification> => {
      const { habitIds, name, ...rest } = fields;
      const json = {
        ...rest,
        id,
        name: await encrypt(name),
        habit_ids: habitIds,
      };

      const res = await ok(
        client.notifications.$post({ json }, giveUpAfter(REPLY_TIMEOUT_MS)),
      );
      const row = await res.json();
      return decryptNotification(row);
    },

    update: async (
      id: string,
      changes: Partial<NotificationFields>,
    ): Promise<JournalNotification> => {
      const { habitIds, name, ...rest } = changes;
      const json = {
        ...rest,
        name: name === undefined ? undefined : await encrypt(name),
        habit_ids: habitIds,
      };

      const res = await ok(notificationById.$patch({ param: { id }, json }));
      const row = await res.json();
      return decryptNotification(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(notificationById.$delete({ param: { id } }));
    },

    setForHabit: async (habitId: string, ids: string[]): Promise<void> => {
      await ok(
        habitById.notifications.$put({
          param: { id: habitId },
          json: { notification_ids: ids },
        }),
      );
    },
  },

  task: {
    list: async (): Promise<Task[]> => {
      // Limits the body too: a stalled one would hold the alarms back.
      const res = await ok(client.tasks.$get({}, giveUpAfter(LIST_TIMEOUT_MS)));
      const rows = await res.json();
      return decryptAll(rows, decryptTask);
    },

    create: async (body: CreateTaskBody): Promise<Task> => {
      const text = await encrypt(body.text);
      const description = await encryptOptional(body.description);
      const location = await encryptOptional(body.location);
      const checklist = await encryptChecklist(body.checklist);

      // With an id it's safe to send again. Without one it would add twice.
      const options =
        body.id === undefined ? undefined : giveUpAfter(REPLY_TIMEOUT_MS);

      const res = await ok(
        client.tasks.$post(
          { json: { ...body, text, description, location, checklist } },
          options,
        ),
      );
      const row = await res.json();
      return decryptTask(row);
    },

    update: async (id: string, body: UpdateTaskBody): Promise<Task> => {
      const text = await encryptOptional(body.text);
      const description = await encryptOptional(body.description);
      const location = await encryptOptional(body.location);
      const checklist = await encryptChecklist(body.checklist);
      const nextChecklist = await encryptChecklist(body.next_checklist);

      const res = await ok(
        taskById.$patch({
          param: { id },
          json: {
            ...body,
            text: text ?? undefined,
            description,
            location,
            checklist,
            next_checklist: nextChecklist,
          },
        }),
      );
      const row = await res.json();
      return decryptTask(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(taskById.$delete({ param: { id } }));
    },
  },

  habit: {
    list: async (): Promise<Habit[]> => {
      await openThisWeek();

      // Limits the body too: a stalled one would hold the alarms back.
      const res = await ok(
        client.habits.$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptHabit);
    },

    create: async (body: CreateHabitBody): Promise<Habit> => {
      const text = await encrypt(body.text);
      const minimum = await encryptOptional(body.minimum);

      // With an id it's safe to send again. Without one it would add twice.
      const options =
        body.id === undefined ? undefined : giveUpAfter(REPLY_TIMEOUT_MS);

      const res = await ok(
        client.habits.$post(
          { json: { ...body, text, minimum, week_start: thisWeek() } },
          options,
        ),
      );
      const row = await res.json();
      return decryptHabit(row);
    },

    update: async (id: string, body: UpdateHabitBody): Promise<Habit> => {
      const text = await encryptOptional(body.text);
      const minimum = await encryptOptional(body.minimum);

      // A wrong clock must not fail a change the week has no part in.
      const changesWeek =
        body.times_per_week !== undefined || body.active !== undefined;
      const weekStart = changesWeek ? thisWeek() : undefined;

      const res = await ok(
        habitById.$patch({
          param: { id },
          json: {
            ...body,
            text: text ?? undefined,
            minimum,
            week_start: weekStart,
          },
        }),
      );
      const row = await res.json();
      return decryptHabit(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(habitById.$delete({ param: { id } }));
    },

    markDone: async (id: string, date: string): Promise<void> => {
      await ok(habitCompletion.$put({ param: { id, date } }));
    },

    unmarkDone: async (id: string, date: string): Promise<void> => {
      await ok(habitCompletion.$delete({ param: { id, date } }));
    },
  },

  mood: {
    list: async (): Promise<Mood[]> => {
      const res = await ok(client.moods.$get());
      const rows = await res.json();
      return decryptAll(rows, decryptMood);
    },
  },

  lessons: {
    list: async (): Promise<Lesson[]> => {
      const res = await ok(
        client.lessons.$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptLesson);
    },

    create: async (body: CreateLessonBody): Promise<Lesson> => {
      const text = await encrypt(body.text);

      // With an id it's safe to send again. Without one it would add twice.
      const options =
        body.id === undefined ? undefined : giveUpAfter(REPLY_TIMEOUT_MS);

      const res = await ok(
        client.lessons.$post({ json: { ...body, text } }, options),
      );
      const row = await res.json();
      return decryptLesson(row);
    },

    update: async (id: string, body: UpdateLessonBody): Promise<Lesson> => {
      const text = await encrypt(body.text);

      const res = await ok(
        lessonById.$patch({ param: { id }, json: { text } }),
      );
      const row = await res.json();
      return decryptLesson(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(lessonById.$delete({ param: { id } }));
    },
  },

  notes: {
    list: async (): Promise<Note[]> => {
      // Limits the body too: a stalled one holds up that note's saves.
      const res = await ok(client.notes.$get({}, giveUpAfter(LIST_TIMEOUT_MS)));
      const rows = await res.json();
      return decryptAll(rows, decryptNote);
    },

    // Creates or replaces, so it's safe to send again. A blank one with no
    // voice note is deleted instead: undefined.
    save: async (id: string, text: string): Promise<Note | undefined> => {
      const blank = text.trim() === "";
      const json = { text: await encrypt(text), blank };

      const res = await ok(
        noteById.$put({ param: { id }, json }, giveUpAfter(REPLY_TIMEOUT_MS)),
      );
      const row = await res.json();
      return row === null ? undefined : decryptNote(row);
    },

    // With its voice notes.
    remove: async (id: string): Promise<void> => {
      await ok(noteById.$delete({ param: { id } }));
    },
  },

  events: {
    list: async (): Promise<JournalEvent[]> => {
      // Limits the body too: a stalled one would hold the alarms back.
      const res = await ok(
        client.events.$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptEvent);
    },

    // Creates or replaces, so it's safe to send again.
    save: async (id: string, body: SaveEventBody): Promise<JournalEvent> => {
      const { name, description, location, ...rest } = body;
      const json = {
        ...rest,
        name: await encrypt(name),
        description: description === null ? null : await encrypt(description),
        location: location === null ? null : await encrypt(location),
      };

      const res = await ok(
        eventById.$put({ param: { id }, json }, giveUpAfter(REPLY_TIMEOUT_MS)),
      );
      const row = await res.json();
      return decryptEvent(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(eventById.$delete({ param: { id } }));
    },
  },

  bucketList: {
    list: async (): Promise<BucketListItem[]> => {
      const res = await ok(
        client["bucket-list"].$get({}, giveUpAfter(LIST_TIMEOUT_MS)),
      );
      const rows = await res.json();
      return decryptAll(rows, decryptBucketListItem);
    },

    create: async (body: CreateBucketListItemBody): Promise<BucketListItem> => {
      const text = await encrypt(body.text);
      const description = await encryptOptional(body.description);
      const location = await encryptOptional(body.location);

      // With an id it's safe to send again. Without one it would add twice.
      const options =
        body.id === undefined ? undefined : giveUpAfter(REPLY_TIMEOUT_MS);

      const res = await ok(
        client["bucket-list"].$post(
          { json: { ...body, text, description, location } },
          options,
        ),
      );
      const row = await res.json();
      return decryptBucketListItem(row);
    },

    update: async (
      id: string,
      body: UpdateBucketListItemBody,
    ): Promise<BucketListItem> => {
      const text = await encryptOptional(body.text);
      const description = await encryptOptional(body.description);
      const location = await encryptOptional(body.location);

      const res = await ok(
        bucketListItemById.$patch({
          param: { id },
          json: { text: text ?? undefined, description, location },
        }),
      );
      const row = await res.json();
      return decryptBucketListItem(row);
    },

    remove: async (id: string): Promise<void> => {
      await ok(bucketListItemById.$delete({ param: { id } }));
    },

    addCompletion: async (
      itemId: string,
      body: CreateCompletionBody,
    ): Promise<BucketListCompletion> => {
      const res = await ok(
        bucketListCompletions.$post(
          { param: { id: itemId }, json: body },
          // Safe to send again: a day already logged returns its completion.
          giveUpAfter(REPLY_TIMEOUT_MS),
        ),
      );
      return res.json();
    },

    removeCompletion: async (id: string): Promise<void> => {
      await ok(bucketListCompletionById.$delete({ param: { id } }));
    },
  },

  weekNote: {
    list: async (): Promise<WeekNote[]> => {
      const res = await ok(client.weeks.$get({}, giveUpAfter(LIST_TIMEOUT_MS)));
      const rows: Week[] = await res.json();
      const noted = rows.flatMap(({ start_date, note }) =>
        note === null ? [] : [{ start_date, note }],
      );
      return decryptAll(noted, decryptWeekNote);
    },

    set: async (weekStart: string, text: string): Promise<void> => {
      const encrypted = await encrypt(text);

      await ok(
        weekByStart.note.$put({
          param: { start_date: weekStart },
          json: { note: encrypted },
        }),
      );
    },
  },
};
