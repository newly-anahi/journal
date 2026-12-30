// Guards the limit on waiting for a reply: without it a save hangs for good, and
// too wide it sends a POST twice or cuts a long download.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateDek } from "@journal/common";

import { api } from "./api";
import { getDek } from "./keyStore";

vi.mock("./keyStore", () => ({ getDek: vi.fn() }));

const URL_SENT = "http://journal.test/api/auth/status";

// Never replies, and rejects like `fetch` when aborted.
const hang = (_input: unknown, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("Aborted", "AbortError")),
    );
  });

// Replies at once, and sends its body after `delayMs` unless aborted.
const slowBody =
  (delayMs: number) => async (_input: unknown, init?: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        init?.signal?.addEventListener("abort", () =>
          controller.error(new DOMException("Aborted", "AbortError")),
        );
        setTimeout(() => {
          const json = JSON.stringify({ setUp: true, signedIn: true });
          controller.enqueue(new TextEncoder().encode(json));
          controller.close();
        }, delayMs);
      },
    });
    const res = new Response(body);
    Object.defineProperty(res, "url", { value: URL_SENT });

    return res;
  };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the wait for a reply", () => {
  it("fails a GET and a PUT that hang", async () => {
    vi.stubGlobal("fetch", hang);

    const get = expect(api.auth.status()).rejects.toThrow(
      "Can't reach your journal",
    );
    const put = expect(
      api.habit.markDone("habit", "2026-12-24"),
    ).rejects.toThrow("Can't reach your journal");
    await vi.advanceTimersByTimeAsync(15_000);

    await get;
    await put;
  });

  it("leaves a hanging POST waiting", async () => {
    vi.mocked(getDek).mockResolvedValue(await generateDek());
    vi.stubGlobal("fetch", hang);
    const settled = vi.fn();

    void api.task.create({ text: "task" }).then(settled, settled);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(settled).not.toHaveBeenCalled();
  });

  it("fails a hanging logout", async () => {
    vi.stubGlobal("fetch", hang);

    const logout = expect(api.auth.logout()).rejects.toThrow(
      "Can't reach your journal",
    );
    await vi.advanceTimersByTimeAsync(5000);

    await logout;
  });

  it("fails a hanging new entry, and a hanging upload", async () => {
    vi.mocked(getDek).mockResolvedValue(await generateDek());
    const fetch = vi.fn(hang);
    vi.stubGlobal("fetch", fetch);
    const clip = {
      id: "clip",
      blob: new Blob(["sound"]),
      mimeType: "audio/webm",
      durationMs: 1000,
      recordedAt: "2026-12-24T10:00:00.000Z",
    };

    const entry = expect(
      api.entry.create({ entry_date: "2026-12-24" }),
    ).rejects.toThrow("Can't reach your journal");
    const upload = expect(api.recording.upload("entry", clip)).rejects.toThrow(
      "Can't reach your journal",
    );
    // Both are encrypted before they are sent.
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await vi.advanceTimersByTimeAsync(31_000);

    await entry;
    await upload;
  });

  // A body that stalls would hold a screen or loading ahead for good.
  it.each([
    ["answers", () => api.promptResponse.listForEntry("entry")],
    ["recordings", () => api.recording.list("entry")],
    ["photos", () => api.photo.list("entry")],
    ["a photo", () => api.photo.image("photo")],
    ["question sets", () => api.promptGroup.list()],
    ["questions", () => api.prompt.list()],
    ["lessons", () => api.lessons.list()],
    ["the bucket list", () => api.bucketList.list()],
    ["week notes", () => api.weekNote.list()],
  ])("gives up on %s whose body stalls", async (_name, read) => {
    // Without a key, a photo fails before its body is read.
    vi.mocked(getDek).mockResolvedValue(await generateDek());
    vi.stubGlobal("fetch", slowBody(90_000));
    const failed = vi.fn();

    void read().catch(failed);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(failed).toHaveBeenCalledWith(
      expect.objectContaining({ name: "AbortError" }),
    );
  });

  it("doesn't cut a slow body", async () => {
    vi.stubGlobal("fetch", slowBody(20_000));

    const status = api.auth.status();
    await vi.advanceTimersByTimeAsync(20_000);

    await expect(status).resolves.toEqual({ setUp: true, signedIn: true });
  });
});

// The server can't read a text, so these say what it goes by.
describe("a note sent", () => {
  const reply = async () => {
    const res = new Response("null", {
      headers: { "Content-Type": "application/json" },
    });
    Object.defineProperty(res, "url", { value: URL_SENT });
    return res;
  };
  const sentBody = (fetch: ReturnType<typeof vi.fn>) => {
    const [, init] = fetch.mock.lastCall as [unknown, RequestInit];
    return init.body;
  };

  it("is marked blank when its text is", async () => {
    vi.mocked(getDek).mockResolvedValue(await generateDek());
    const fetch = vi.fn(reply);
    vi.stubGlobal("fetch", fetch);

    await api.notes.save("note", " \n");

    const body = sentBody(fetch) as string;
    expect(JSON.parse(body)).toMatchObject({ blank: true });
  });

  it("goes with a clip as empty text, for a note to make", async () => {
    vi.mocked(getDek).mockResolvedValue(await generateDek());
    const fetch = vi.fn(reply);
    vi.stubGlobal("fetch", fetch);

    await api.recording.uploadToNote("note", {
      id: "clip",
      blob: new Blob(["sound"]),
      mimeType: "audio/webm",
      durationMs: 1000,
      recordedAt: "2026-12-27T10:00:00.000Z",
    });

    const form = sentBody(fetch) as FormData;
    const sent = form.get("note_text") as string;
    // Encrypted nothing: the version, then its IV and tag alone.
    expect(sent).toMatch(/^v1\.[A-Za-z0-9+/]{38}==$/);
  });
});
