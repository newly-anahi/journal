import { hc } from "hono/client";
import type { InferRequestType, InferResponseType } from "hono/client";

import {
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  type Dek,
} from "@journal/common";
import type { AppType } from "@journal/server";
import { DateTime } from "luxon";

import { getDek } from "./keyStore";

// Raw typed RPC client — routes, params, and response bodies all come from
// the server's inferred AppType (type-only import, so no server code is
// bundled). `api` below wraps it into a friendlier surface — components call
// api.entry.create(...) etc. instead of touching this directly.
// A 401 from any route but /api/auth/* means the session is gone. The
// handler is set once at startup (main.ts), because api.ts can't import the
// router without a cycle.
let onUnauthorized: () => void = () => {};

export const setUnauthorizedHandler = (handler: () => void): void => {
  onUnauthorized = handler;
};

const fetchWithUnauthorizedHandler: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  const isAuthRoute = new URL(res.url).pathname.startsWith("/api/auth/");
  if (res.status === 401 && !isAuthRoute) onUnauthorized();
  return res;
};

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
type UpdateEntryBody = InferRequestType<typeof entryById.$put>["json"];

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

export type Prompt = InferResponseType<typeof client.prompts.$get>[number];
type CreatePromptBody = InferRequestType<typeof client.prompts.$post>["json"];
const promptById = client.prompts[":id"];

// Status 200 named: the param validator adds a 400 body to the inferred union.
export type PromptResponse = InferResponseType<
  typeof entryPromptResponses.$get,
  200
>[number];
const promptResponseById = client["prompt-responses"][":id"];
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

export type Task = InferResponseType<typeof client.tasks.$get>[number];
type CreateTaskBody = InferRequestType<typeof client.tasks.$post>["json"];
const taskById = client.tasks[":id"];
type UpdateTaskBody = InferRequestType<typeof taskById.$patch>["json"];

export type BucketListItem = InferResponseType<
  (typeof client)["bucket-list"]["$get"]
>[number];
type CreateBucketListItemBody = InferRequestType<
  (typeof client)["bucket-list"]["$post"]
>["json"];
const bucketListItemById = client["bucket-list"][":id"];
type UpdateBucketListItemBody = InferRequestType<
  typeof bucketListItemById.$patch
>["json"];
const bucketListCompletions = bucketListItemById.completions;
type CreateCompletionBody = InferRequestType<
  typeof bucketListCompletions.$post
>["json"];
const bucketListCompletionById = client["bucket-list-completions"][":id"];

export type Tag = InferResponseType<typeof client.tags.$get>[number];
type CreateTagBody = InferRequestType<typeof client.tags.$post>["json"];
const tagById = client.tags[":id"];

// ============= Encryption =============

// Every free-text column is encrypted here on write and decrypted on read, so
// everything past `api` handles plaintext. The DEK comes from IndexedDB once
// and stays in memory; locking reloads the page, which drops it.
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

const decryptTask = async (task: Task): Promise<Task> => {
  return { ...task, text: await decrypt(task.text) };
};

const decryptTag = async (tag: Tag): Promise<Tag> => {
  return { ...tag, name: await decrypt(tag.name) };
};

// The server can't order by an encrypted name, so tag lists sort here.
const sortByName = <T extends { name: string }>(rows: T[]): T[] => {
  return [...rows].sort((a, b) => a.name.localeCompare(b.name));
};

const decryptBucketListItem = async (
  item: BucketListItem,
): Promise<BucketListItem> => {
  return { ...item, text: await decrypt(item.text) };
};

const decryptAll = async <T, R>(
  rows: T[],
  decryptRow: (row: T) => Promise<R>,
): Promise<R[]> => {
  return Promise.all(rows.map(decryptRow));
};

const defaultEntryName = (entryDate: string): string => {
  return DateTime.fromISO(entryDate, { zone: "utc" }).toFormat("MMMM d, yyyy");
};

export const api = {
  auth: {
    status: async (): Promise<AuthStatus> => {
      const res = await client.auth.status.$get();
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.json();
    },

    salt: async (): Promise<string> => {
      const res = await client.auth.salt.$get();
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const body = await res.json();
      return body.salt;
    },

    setup: async (body: SetupBody): Promise<void> => {
      const res = await client.auth.setup.$post({ json: body });
      // The 409 comes from the server's error handler, which has no typed body.
      const status: number = res.status;
      if (status === 409) throw new Error("This journal is already set up");
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },

    // Resolves to the wrapped DEK, or null when the key doesn't match.
    login: async (authKey: string): Promise<string | null> => {
      const res = await client.auth.login.$post({ json: { authKey } });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const body = await res.json();
      return body.wrappedDek;
    },

    logout: async (): Promise<void> => {
      const res = await client.auth.logout.$post();
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  entry: {
    list: async (): Promise<Entry[]> => {
      const res = await client.entries.$get();
      return decryptAll(await res.json(), decryptEntry);
    },

    create: async (body: CreateEntryBody): Promise<Entry> => {
      const name = body.name ?? defaultEntryName(body.entry_date);
      const res = await client.entries.$post({
        json: {
          ...body,
          name: await encrypt(name),
          body: await encryptOptional(body.body),
        },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptEntry(await res.json());
    },

    update: async (id: string, body: UpdateEntryBody): Promise<Entry> => {
      const res = await entryById.$put({
        param: { id },
        json: {
          ...body,
          name: await encrypt(body.name),
          body: (await encryptOptional(body.body)) ?? null,
        },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptEntry(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await entryById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },

    addPromptGroup: async (
      id: string,
      body: AddPromptGroupBody,
    ): Promise<PromptResponse[]> => {
      const res = await entryPromptGroups.$post({ param: { id }, json: body });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptAll(await res.json(), decryptPromptResponse);
    },
  },

  promptGroup: {
    list: async (): Promise<PromptGroup[]> => {
      const res = await client["prompt-groups"].$get();
      const groups = await decryptAll(await res.json(), decryptPromptGroup);
      return sortByName(groups);
    },

    create: async (body: CreatePromptGroupBody): Promise<PromptGroup> => {
      const res = await client["prompt-groups"].$post({
        json: {
          name: await encrypt(body.name),
          description: await encryptOptional(body.description),
        },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptPromptGroup(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await promptGroupById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  prompt: {
    list: async (): Promise<Prompt[]> => {
      const res = await client.prompts.$get();
      return decryptAll(await res.json(), decryptPrompt);
    },

    create: async (body: CreatePromptBody): Promise<Prompt> => {
      const res = await client.prompts.$post({
        json: { ...body, text: await encrypt(body.text) },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptPrompt(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await promptById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  promptResponse: {
    listForEntry: async (entryId: string): Promise<PromptResponse[]> => {
      const res = await entryPromptResponses.$get({ param: { id: entryId } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptAll(await res.json(), decryptPromptResponse);
    },

    // A one-off prompt typed directly onto an entry -- POST /entries/:id/prompt-responses.
    create: async (
      entryId: string,
      body: CreatePromptResponseBody,
    ): Promise<PromptResponse> => {
      const res = await entryPromptResponses.$post({
        param: { id: entryId },
        json: { prompt_text: await encrypt(body.prompt_text) },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptPromptResponse(await res.json());
    },

    update: async (
      id: string,
      body: UpdatePromptResponseBody,
    ): Promise<PromptResponse> => {
      const res = await promptResponseById.$patch({
        param: { id },
        json: { response: (await encryptOptional(body.response)) ?? null },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptPromptResponse(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await promptResponseById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  // The server holds only ciphertext audio. The mime type and duration are
  // plaintext columns, so they pass through as sent.
  recording: {
    list: async (entryId: string): Promise<Recording[]> => {
      const res = await entryRecordings.$get({ param: { id: entryId } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.json();
    },

    upload: async (
      entryId: string,
      blob: Blob,
      mimeType: string,
      durationMs: number,
      promptResponseId?: string,
    ): Promise<Recording> => {
      const plaintext = new Uint8Array(await blob.arrayBuffer());
      const encrypted = await encryptBytes(await requireDek(), plaintext);
      const audio = new File([encrypted], "recording", {
        type: "application/octet-stream",
      });

      const res = await entryRecordings.$post({
        param: { id: entryId },
        form: {
          audio,
          mime_type: mimeType,
          duration_ms: String(Math.round(durationMs)),
          // Omitted = a recording of the entry's journal body.
          ...(promptResponseId === undefined
            ? {}
            : { prompt_response_id: promptResponseId }),
        },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.json();
    },

    // Takes the row's mime type because the server only stores ciphertext:
    // the decrypted bytes need it to become a playable Blob.
    audio: async (id: string, mimeType: string): Promise<Blob> => {
      const res = await recordingById.audio.$get({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);

      const encrypted = new Uint8Array(await res.arrayBuffer());
      const decrypted = await decryptBytes(await requireDek(), encrypted);
      return new Blob([decrypted], { type: mimeType });
    },

    remove: async (id: string): Promise<void> => {
      const res = await recordingById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  task: {
    list: async (): Promise<Task[]> => {
      const res = await client.tasks.$get();
      return decryptAll(await res.json(), decryptTask);
    },

    create: async (body: CreateTaskBody): Promise<Task> => {
      const res = await client.tasks.$post({
        json: { text: await encrypt(body.text) },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptTask(await res.json());
    },

    update: async (id: string, body: UpdateTaskBody): Promise<Task> => {
      const res = await taskById.$patch({
        param: { id },
        json: {
          ...body,
          text: (await encryptOptional(body.text)) ?? undefined,
        },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptTask(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await taskById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  bucketList: {
    list: async (): Promise<BucketListItem[]> => {
      const res = await client["bucket-list"].$get();
      return decryptAll(await res.json(), decryptBucketListItem);
    },

    create: async (body: CreateBucketListItemBody): Promise<BucketListItem> => {
      const res = await client["bucket-list"].$post({
        json: { ...body, text: await encrypt(body.text) },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptBucketListItem(await res.json());
    },

    update: async (
      id: string,
      body: UpdateBucketListItemBody,
    ): Promise<BucketListItem> => {
      const res = await bucketListItemById.$patch({
        param: { id },
        json: body,
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptBucketListItem(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await bucketListItemById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },

    addCompletion: async (
      itemId: string,
      body: CreateCompletionBody,
    ): Promise<BucketListItem["completions"][number]> => {
      const res = await bucketListCompletions.$post({
        param: { id: itemId },
        json: body,
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.json();
    },

    removeCompletion: async (id: string): Promise<void> => {
      const res = await bucketListCompletionById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },

  tag: {
    list: async (): Promise<Tag[]> => {
      const res = await client.tags.$get();
      const tags = await decryptAll(await res.json(), decryptTag);
      return sortByName(tags);
    },

    // Does not dedupe: ciphertext can't be compared server-side, so callers
    // check the decrypted list first (see useBucketList's createTag).
    create: async (body: CreateTagBody): Promise<Tag> => {
      const res = await client.tags.$post({
        json: { name: await encrypt(body.name) },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return decryptTag(await res.json());
    },

    remove: async (id: string): Promise<void> => {
      const res = await tagById.$delete({ param: { id } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
    },
  },
};
