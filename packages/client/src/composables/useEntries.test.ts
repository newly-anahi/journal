// Guards a rename or a move against a diary save: either one could put the
// other's old value back with no error.
import { describe, expect, it, vi } from "vitest";

import { api, type Entry } from "../api";
import { useEntries } from "./useEntries";

vi.mock("../api", () => ({
  api: { entry: { list: vi.fn(), update: vi.fn() } },
}));

const { loadEntries, patchEntry, findEntry } = useEntries();

describe("patchEntry", () => {
  it("keeps every field when writes are sent together", async () => {
    const before: Entry = {
      id: "entry",
      entry_date: "2026-12-24",
      name: "December 24, 2026",
      body: "old",
      favorite: false,
      has_answer_or_recording: false,
    };
    vi.mocked(api.entry.list).mockResolvedValue([before]);
    let stored = before;
    vi.mocked(api.entry.update).mockImplementation(async (_id, change) => {
      stored = { ...stored, ...change };
      return stored;
    });
    await loadEntries();

    await Promise.all([
      patchEntry("entry", { body: "new" }),
      patchEntry("entry", { name: "Lisbon" }),
      patchEntry("entry", { entry_date: "2026-12-23" }),
    ]);

    expect(findEntry("2026-12-23")).toEqual({
      id: "entry",
      entry_date: "2026-12-23",
      name: "Lisbon",
      body: "new",
      favorite: false,
      has_answer_or_recording: false,
    });
  });
});
