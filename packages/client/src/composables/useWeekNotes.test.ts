// Guards a note left half-saved: typing and then leaving the week must neither
// lose the text nor let an older save land after a newer one.
import { effectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { useWeekNoteBox, useWeekNotes } from "./useWeekNotes";

vi.mock("../api", () => ({
  api: { weekNote: { list: vi.fn(), set: vi.fn() } },
}));

const { loaded, loadError, loadWeekNotes, weekNoteOf } = useWeekNotes();

// A box as mounted on screen; `leave` unmounts it.
const openBox = (week: string) => {
  const scope = effectScope();
  const box = scope.run(() => useWeekNoteBox(week));
  if (box === undefined) throw new Error("scope inactive");

  return { ...box, leave: () => scope.stop() };
};

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(api.weekNote.set).mockReset();
  // A draft's first save reads the stored notes.
  vi.mocked(api.weekNote.list).mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useWeekNotes", () => {
  it("tries the load again after a failure", async () => {
    vi.mocked(api.weekNote.list)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([{ week_start: "2026-11-02", text: "sleep" }]);

    await loadWeekNotes();
    expect(loaded.value).toBe(false);
    expect(loadError.value).toBe("offline");

    await loadWeekNotes();
    expect(loaded.value).toBe(true);
    expect(weekNoteOf("2026-11-02")).toBe("sleep");
  });

  it("saves a failed draft again when its box is opened", async () => {
    vi.mocked(api.weekNote.set).mockRejectedValueOnce(new Error("offline"));

    const box = openBox("2026-11-09");
    box.text.value = "walk more";
    box.leave();
    await settle();
    expect(weekNoteOf("2026-11-09")).toBe("walk more");

    const again = openBox("2026-11-09");
    await settle();

    expect(again.text.value).toBe("walk more");
    expect(api.weekNote.set).toHaveBeenCalledTimes(2);
    expect(api.weekNote.set).toHaveBeenLastCalledWith(
      "2026-11-09",
      "walk more",
    );
    again.leave();

    // Saved now: the next box has nothing to send.
    openBox("2026-11-09").leave();
    await settle();
    expect(api.weekNote.set).toHaveBeenCalledTimes(2);
  });

  it("keeps newer text when an older save finishes after the box was left", async () => {
    const sent: string[] = [];
    let finishFirst = () => {};
    vi.mocked(api.weekNote.set).mockImplementation((_week, text) => {
      sent.push(text);
      if (sent.length > 1) return Promise.resolve();

      return new Promise((resolve) => {
        finishFirst = resolve;
      });
    });

    const box = openBox("2026-11-16");
    box.text.value = "one";
    box.flush();
    await settle();
    box.text.value = "two";
    box.leave();

    const again = openBox("2026-11-16");
    again.text.value = "three";
    again.flush();
    await settle();

    finishFirst();
    await settle();

    expect(sent.at(-1)).toBe("three");
    expect(sent).not.toContain("two");
    expect(weekNoteOf("2026-11-16")).toBe("three");
    again.leave();
  });
});
