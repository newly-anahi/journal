// Guards a user's typing from being lost or reordered: a stale value saved
// last, two saves racing, or a failed save quietly dropped, all leave the
// stored entry different from what's on screen with no error shown.
import { effectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markReachable, markUnreachable } from "../connection";
import { useAutosave } from "./useAutosave";

const DELAY_MS = 800;

type Call = { value: string; finish: (saved: boolean) => void };

// A save the test finishes by hand.
const controllableSave = () => {
  const calls: Call[] = [];
  let running = 0;
  let maxRunning = 0;

  const save = (value: string): Promise<boolean> => {
    running++;
    maxRunning = Math.max(maxRunning, running);

    return new Promise((resolve) => {
      calls.push({
        value,
        finish: (saved) => {
          running--;
          resolve(saved);
        },
      });
    });
  };

  return { save, calls, maxRunning: () => maxRunning };
};

const settle = () => vi.advanceTimersByTimeAsync(0);

let scope = effectScope();

const setup = () => {
  const control = controllableSave();
  const autosave = scope.run(() => useAutosave(control.save));
  if (autosave === undefined) throw new Error("scope inactive");

  return { ...control, ...autosave };
};

beforeEach(() => {
  vi.useFakeTimers();
  // The composable only touches these two.
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  markReachable();
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useAutosave", () => {
  it("debounces: only the last value in a burst is saved", async () => {
    const { schedule, calls } = setup();

    schedule("a");
    await vi.advanceTimersByTimeAsync(DELAY_MS - 1);
    schedule("ab");
    await vi.advanceTimersByTimeAsync(DELAY_MS - 1);
    expect(calls).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);

    expect(calls.map((call) => call.value)).toEqual(["ab"]);
  });

  it("never runs two saves at once, and the newest value saves last", async () => {
    const { schedule, calls, maxRunning } = setup();

    schedule("one");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(calls).toHaveLength(1);

    schedule("two");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    schedule("three");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(calls).toHaveLength(1);

    calls[0]?.finish(true);
    await settle();
    expect(calls.map((call) => call.value)).toEqual(["one", "three"]);

    calls[1]?.finish(true);
    await settle();

    expect(maxRunning()).toBe(1);
    expect(calls).toHaveLength(2);
  });

  it("a failed save is retried on the next flush", async () => {
    const { schedule, flush, calls } = setup();

    schedule("draft");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    calls[0]?.finish(false);
    await settle();
    expect(calls).toHaveLength(1);

    const flushed = flush();
    await settle();
    expect(calls.map((call) => call.value)).toEqual(["draft", "draft"]);

    calls[1]?.finish(true);
    await flushed;
  });

  it("a failed save goes out when the connection returns", async () => {
    const { schedule, calls } = setup();

    schedule("draft");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    markUnreachable();
    calls[0]?.finish(false);
    await settle();

    markReachable();
    await settle();

    expect(calls.map((call) => call.value)).toEqual(["draft", "draft"]);

    calls[1]?.finish(true);
  });

  it("sends nothing on reconnect when nothing is pending", async () => {
    const { schedule, calls } = setup();

    schedule("saved");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    calls[0]?.finish(true);
    await settle();

    markUnreachable();
    await settle();
    markReachable();
    await settle();

    expect(calls).toHaveLength(1);
  });

  it("a failed save doesn't overwrite a value typed meanwhile", async () => {
    const { schedule, calls } = setup();

    schedule("old");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    schedule("new");
    calls[0]?.finish(false);
    await settle();

    expect(calls.map((call) => call.value)).toEqual(["old", "new"]);

    calls[1]?.finish(true);
    await settle();

    expect(calls).toHaveLength(2);
  });

  it("a failed save is retried on the next schedule", async () => {
    const { schedule, calls } = setup();

    schedule("draft");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    calls[0]?.finish(false);
    await settle();

    schedule("draft+");
    await vi.advanceTimersByTimeAsync(DELAY_MS);

    expect(calls.map((call) => call.value)).toEqual(["draft", "draft+"]);
  });

  it("flush during an in-flight save saves the newer value after it", async () => {
    const { schedule, flush, calls } = setup();

    schedule("one");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    schedule("two");

    const flushed = flush();
    await settle();
    expect(calls).toHaveLength(1);

    calls[0]?.finish(true);
    await settle();
    expect(calls.map((call) => call.value)).toEqual(["one", "two"]);

    calls[1]?.finish(true);
    await flushed;
  });

  it("flush saves immediately without waiting for the debounce", async () => {
    const { schedule, flush, calls } = setup();

    schedule("now");
    const flushed = flush();
    await settle();

    expect(calls.map((call) => call.value)).toEqual(["now"]);

    calls[0]?.finish(true);
    await flushed;
  });

  it("cancel drops the pending value but lets the in-flight save finish", async () => {
    const { schedule, cancel, flush, calls } = setup();

    schedule("in flight");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    schedule("dropped");
    cancel();

    calls[0]?.finish(true);
    await vi.advanceTimersByTimeAsync(DELAY_MS * 2);
    await flush();

    expect(calls.map((call) => call.value)).toEqual(["in flight"]);
  });

  it("ending the owning scope flushes pending work", async () => {
    const { schedule, calls } = setup();

    schedule("last words");
    scope.stop();
    await settle();

    expect(calls.map((call) => call.value)).toEqual(["last words"]);
  });
});
