// Guards an export: it must not go ahead with typed text left behind.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDrafts } from "./drafts";
import { saveAll } from "./saveAll";

vi.mock("./composables/useUploads", () => ({
  sendAllUnsent: async () => ({ notes: 0, photos: 0 }),
}));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("saveAll", () => {
  it("names text still unsaved, though no save of it failed", async () => {
    // As a merge does: each save leaves more to send.
    const drafts = createDrafts<string>(async (key) => {
      drafts.schedule(key, `${drafts.get(key)}+`);
    });
    drafts.schedule("day", "typed");

    expect(await saveAll()).toEqual(["some text"]);
    drafts.discard("day");
  });
});
