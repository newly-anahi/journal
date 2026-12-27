// Guards a user's typing from being lost or reordered: a stale value saved
// last, two saves racing, or a failed save quietly dropped, all leave the
// stored text different from what was typed.
import { effectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDraft } from "./composables/useDraft";
import { markReachable, markUnreachable } from "./connection";
import { createDrafts, flushDrafts } from "./drafts";
import { createTextDrafts } from "./textDrafts";

const DELAY_MS = 800;

type Call = {
  key: string;
  value: string;
  succeed: () => void;
  fail: () => void;
};

// Drafts whose saves the test finishes by hand.
const setup = () => {
  const calls: Call[] = [];
  const drafts = createDrafts<string>((key, value) => {
    return new Promise<void>((resolve, reject) => {
      calls.push({
        key,
        value,
        succeed: resolve,
        fail: () => reject(new Error("offline")),
      });
    });
  });

  return { drafts, calls, sent: () => calls.map((call) => call.value) };
};

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  markReachable();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("saving", () => {
  it("saves only the last value of a burst, once typing pauses", async () => {
    const { drafts, sent } = setup();

    drafts.schedule("a", "h");
    await vi.advanceTimersByTimeAsync(DELAY_MS - 1);
    drafts.schedule("a", "hi");
    await vi.advanceTimersByTimeAsync(DELAY_MS - 1);
    expect(sent()).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(sent()).toEqual(["hi"]);
  });

  it("runs one save of a key at a time, the newest value last", async () => {
    const { drafts, calls, sent } = setup();

    drafts.schedule("a", "one");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    drafts.schedule("a", "two");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    drafts.schedule("a", "three");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    expect(sent()).toEqual(["one"]);

    calls[0]?.succeed();
    await settle();
    expect(sent()).toEqual(["one", "three"]);

    calls[1]?.succeed();
    await settle();
    expect(sent()).toEqual(["one", "three"]);
    expect(drafts.get("a")).toBeUndefined();
  });

  it("doesn't hold one key's save behind another's", async () => {
    const { drafts, calls } = setup();

    drafts.schedule("a", "one");
    drafts.schedule("b", "two");
    await vi.advanceTimersByTimeAsync(DELAY_MS);

    expect(calls.map((call) => call.key)).toEqual(["a", "b"]);
  });
});

describe("a change undone during its own save", () => {
  it("is still sent, on a text draft that reads before it sends", async () => {
    const sent: string[] = [];
    let finishRead = () => {};
    let finishWrite = () => {};
    const drafts = createTextDrafts(
      () => new Promise((resolve) => (finishRead = () => resolve(""))),
      (_, text) => {
        sent.push(text);
        return new Promise<void>((resolve) => (finishWrite = resolve));
      },
    );

    drafts.type("a", "Films", "");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    drafts.type("a", "Filmss", "");
    finishRead();
    await settle();
    drafts.type("a", "Films", "");
    finishWrite();
    await settle();
    expect(drafts.get("a")).toBe("Films");

    await vi.advanceTimersByTimeAsync(DELAY_MS);
    finishWrite();
    await settle();

    expect(sent).toEqual(["Filmss", "Films"]);
    expect(drafts.get("a")).toBeUndefined();
  });
});

describe("a failed save", () => {
  const failOnce = async () => {
    const control = setup();
    control.drafts.schedule("a", "draft");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    control.calls[0]?.fail();
    await settle();

    return control;
  };

  it("keeps the value and says why, until a save succeeds", async () => {
    const { drafts, calls } = await failOnce();
    expect(drafts.get("a")).toBe("draft");
    expect(drafts.errorOf("a")).toBe("offline");

    drafts.flush("a");
    await settle();
    calls[1]?.succeed();
    await settle();

    expect(drafts.get("a")).toBeUndefined();
    expect(drafts.errorOf("a")).toBeNull();
  });

  it("goes out again when the server is reachable again", async () => {
    const { sent } = await failOnce();

    markUnreachable();
    await settle();
    markReachable();
    await settle();

    expect(sent()).toEqual(["draft", "draft"]);
  });

  it("goes out again on flushDrafts", async () => {
    const { sent } = await failOnce();

    flushDrafts();
    await settle();

    expect(sent()).toEqual(["draft", "draft"]);
  });

  it("never replaces a value typed meanwhile", async () => {
    const { drafts, calls } = setup();

    drafts.schedule("a", "old");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    drafts.schedule("a", "new");
    calls[0]?.fail();
    await settle();

    expect(drafts.get("a")).toBe("new");
  });
});

describe("discard", () => {
  it("drops the value, so nothing more is sent", async () => {
    const { drafts, calls, sent } = setup();

    drafts.schedule("a", "in flight");
    await vi.advanceTimersByTimeAsync(DELAY_MS);
    drafts.schedule("a", "dropped");
    drafts.discard("a");
    calls[0]?.fail();
    await vi.advanceTimersByTimeAsync(DELAY_MS);

    expect(sent()).toEqual(["in flight"]);
    expect(drafts.errorOf("a")).toBeNull();
  });
});

describe("useDraft", () => {
  it("saves what a closed editor left, and again when one reopens", async () => {
    const { drafts, calls, sent } = setup();

    const first = effectScope();
    first.run(() => useDraft(drafts, "a"))?.schedule("draft");
    first.stop();
    await settle();
    expect(sent()).toEqual(["draft"]);

    calls[0]?.fail();
    await settle();
    expect(drafts.get("a")).toBe("draft");

    const second = effectScope();
    second.run(() => useDraft(drafts, "a"));
    await settle();
    expect(sent()).toEqual(["draft", "draft"]);
    second.stop();
  });
});
