// Guards the limit on waiting for a reply: without it a save hangs for good, and
// too wide it sends a POST twice or cuts a long download.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { decryptBytes, encryptBytes, generateDek } from "@journal/common";

import { api } from "./api";
import { getDek } from "./keyStore";

vi.mock("./keyStore", () => ({ getDek: vi.fn() }));

// One for the file: `api` keeps the first key it reads.
const DEK = generateDek();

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
    vi.mocked(getDek).mockResolvedValue(await DEK);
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
    vi.mocked(getDek).mockResolvedValue(await DEK);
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
    ["question sets", () => api.promptGroup.list()],
    ["questions", () => api.prompt.list()],
    ["lessons", () => api.lessons.list()],
    ["the bucket list", () => api.bucketList.list()],
    ["week notes", () => api.weekNote.list()],
  ])("gives up on %s whose body stalls", async (_name, read) => {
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
    vi.mocked(getDek).mockResolvedValue(await DEK);
    const fetch = vi.fn(reply);
    vi.stubGlobal("fetch", fetch);

    await api.notes.save("note", " \n");

    const body = sentBody(fetch) as string;
    expect(JSON.parse(body)).toMatchObject({ blank: true });
  });

  it("goes with a clip as empty text, for a note to make", async () => {
    vi.mocked(getDek).mockResolvedValue(await DEK);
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

// A photo is the picked file: tens of MB either way, and never remade.
describe("a photo", () => {
  const JPEG = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];

  // Replies at once, stating `length`, and sends `bytes` after `delayMs`.
  const image =
    (bytes: Uint8Array, delayMs: number, length: number | null) =>
    async (_input: unknown, init?: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener("abort", () =>
            controller.error(new DOMException("Aborted", "AbortError")),
          );
          setTimeout(() => {
            controller.enqueue(bytes);
            controller.close();
          }, delayMs);
        },
      });
      const headers: Record<string, string> =
        length === null ? {} : { "Content-Length": String(length) };
      const res = new Response(body, { headers });
      Object.defineProperty(res, "url", { value: URL_SENT });

      return res;
    };

  const stored = async (bytes: number[]) => {
    vi.mocked(getDek).mockResolvedValue(await DEK);
    return encryptBytes(await DEK, new Uint8Array(bytes));
  };

  it("is sent byte for byte", async () => {
    const dek = await DEK;
    vi.mocked(getDek).mockResolvedValue(dek);
    const fetch = vi.fn(image(new TextEncoder().encode("{}"), 0, null));
    vi.stubGlobal("fetch", fetch);
    const blob = new Blob([new Uint8Array(JPEG)]);

    const sent = api.photo.upload("entry", {
      id: "photo",
      blob,
      pickedAt: "2026-12-31T10:00:00.000Z",
    });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(0);
    await sent;

    const [, init] = fetch.mock.lastCall as [unknown, RequestInit];
    const file = (init.body as FormData).get("photo") as File;
    const encrypted = new Uint8Array(await file.arrayBuffer());
    expect([...(await decryptBytes(dek, encrypted))]).toEqual(JPEG);
  });

  it.each([
    ["a stored JPEG", JPEG, "image/jpeg"],
    ["a PNG", [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], "image/png"],
  ])("comes back as what it is: %s", async (_name, bytes, type) => {
    const encrypted = await stored(bytes);
    vi.stubGlobal("fetch", image(encrypted, 0, encrypted.length));

    const blob = api.photo.image("photo");
    await vi.advanceTimersByTimeAsync(0);

    expect((await blob).type).toBe(type);
  });

  it("has time by its size to arrive", async () => {
    const encrypted = await stored(JPEG);
    // 20 MB has 30 seconds and 400 more.
    vi.stubGlobal("fetch", image(encrypted, 420_000, 20_000_000));

    const blob = api.photo.image("photo");
    await vi.advanceTimersByTimeAsync(420_000);

    await expect(blob).resolves.toBeInstanceOf(Blob);
  });

  it.each([
    ["stating 1 MB", 1_000_000, 50_000],
    ["stating no size", null, 1_078_576],
  ])("fails in the end when stalled, %s", async (_name, length, limitMs) => {
    const encrypted = await stored(JPEG);
    vi.stubGlobal("fetch", image(encrypted, 2_000_000, length));
    const failed = vi.fn();

    void api.photo.image("photo").catch(failed);
    await vi.advanceTimersByTimeAsync(limitMs - 1);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(failed).toHaveBeenCalledWith(
      expect.objectContaining({ name: "AbortError" }),
    );
  });

  it("has time by its size to be sent", async () => {
    vi.mocked(getDek).mockResolvedValue(await DEK);
    const fetch = vi.fn(hang);
    vi.stubGlobal("fetch", fetch);
    const failed = vi.fn();
    const blob = new Blob([new Uint8Array(5_000_000)]);

    void api.photo
      .upload("entry", { id: "photo", blob, pickedAt: "" })
      .catch(failed);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());

    // 30 seconds, and 100 for 5 MB.
    await vi.advanceTimersByTimeAsync(129_000);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(failed).toHaveBeenCalled();
  });
});
