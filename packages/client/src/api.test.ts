// Guards the limit on waiting for a reply: without it a save hangs for good, and
// too wide it sends a POST twice or cuts a long download.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "./api";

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
    vi.stubGlobal("fetch", hang);
    const settled = vi.fn();

    void api.auth.logout().then(settled, settled);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(settled).not.toHaveBeenCalled();
  });

  it("doesn't cut a slow body", async () => {
    vi.stubGlobal("fetch", slowBody(20_000));

    const status = api.auth.status();
    await vi.advanceTimersByTimeAsync(20_000);

    await expect(status).resolves.toEqual({ setUp: true, signedIn: true });
  });
});
