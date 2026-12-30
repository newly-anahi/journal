// Guards a note's text: what's typed must reach the server, or stay listed.
import { effectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../api";
import { noteDrafts, useNoteBox, useNotes } from "./useNotes";

vi.mock("../api", () => ({
  api: { notes: { list: vi.fn(), save: vi.fn(), remove: vi.fn() } },
}));

const { listed, reloadNotes } = useNotes();

const note = (id: string, text: string) => ({
  id,
  text,
  has_recording: false,
  updated_at: "2026-12-27T10:00:00.000Z",
});

// The server holds these until a test changes them.
const serverHolds = async (...notes: ReturnType<typeof note>[]) => {
  vi.mocked(api.notes.list).mockResolvedValue(notes);
  await reloadNotes();
};

// A box as mounted on screen; `leave` unmounts it.
const openBox = (id: string) => {
  const scope = effectScope();
  const box = scope.run(() => useNoteBox(id));
  if (box === undefined) throw new Error("scope inactive");

  return { ...box, leave: () => scope.stop() };
};

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.mocked(api.notes.save).mockImplementation(async (id, text) =>
    note(id, text),
  );
  await serverHolds();
});

afterEach(() => {
  noteDrafts.keys().forEach(noteDrafts.discard);
  vi.useRealTimers();
});

describe("useNotes", () => {
  it("stores a new note's text", async () => {
    const box = openBox("new");
    box.text.value = "Films";
    box.leave();
    await settle();

    expect(api.notes.save).toHaveBeenCalledExactlyOnceWith("new", "Films");
    expect(listed.value).toMatchObject([{ id: "new", text: "Films" }]);
  });

  it("stores again a note deleted elsewhere", async () => {
    await serverHolds(note("a", "Films"));
    const box = openBox("a");
    vi.mocked(api.notes.list).mockResolvedValue([]);
    box.text.value = "Films\nAlien";
    box.leave();
    await settle();

    expect(api.notes.save).toHaveBeenCalledExactlyOnceWith("a", "Films\nAlien");
  });

  it("deletes a note saved blank, and tries again after a failure", async () => {
    await serverHolds(note("a", "Films"));
    vi.mocked(api.notes.remove).mockRejectedValueOnce(new Error("offline"));

    const box = openBox("a");
    await settle();
    box.remove();
    await settle();

    expect(box.error.value).toBe("offline");
    expect(listed.value).toEqual([]);

    box.leave();
    await settle();

    expect(api.notes.remove).toHaveBeenCalledTimes(2);
    expect(api.notes.save).not.toHaveBeenCalled();
    expect(noteDrafts.keys()).toEqual([]);
    expect(listed.value).toEqual([]);
  });

  it("keeps text another device added to a note being cleared", async () => {
    await serverHolds(note("a", "Films"));
    const box = openBox("a");
    vi.mocked(api.notes.list).mockResolvedValue([note("a", "Films, Alien")]);

    box.text.value = "";
    await vi.advanceTimersByTimeAsync(5000);

    expect(api.notes.remove).not.toHaveBeenCalled();
    expect(api.notes.save).toHaveBeenCalledExactlyOnceWith("a", ", Alien");
    box.leave();
  });

  it("deletes a note emptied, typed in, then binned during the send", async () => {
    await serverHolds(note("a", "Films"));
    let finishList = () => {};
    vi.mocked(api.notes.list).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishList = () => resolve([note("a", "Films")]);
        }),
    );
    let finishSave = () => {};
    vi.mocked(api.notes.save).mockImplementation(
      (id, text) =>
        new Promise((resolve) => {
          finishSave = () => resolve(note(id, text));
        }),
    );
    const box = openBox("a");
    await settle();

    box.text.value = "";
    await vi.advanceTimersByTimeAsync(800);
    box.text.value = "Rent";
    finishList();
    await settle();
    box.remove();
    finishSave();
    await settle();

    expect(api.notes.save).toHaveBeenCalledExactlyOnceWith("a", "Rent");
    expect(api.notes.remove).toHaveBeenCalledExactlyOnceWith("a");
    expect(listed.value).toEqual([]);
    box.leave();
  });

  it("lists what's typed and unsaved first, and no emptied note", async () => {
    await serverHolds(note("a", "Films"), note("b", "Rent"));
    vi.mocked(api.notes.save).mockRejectedValue(new Error("offline"));
    vi.mocked(api.notes.remove).mockRejectedValue(new Error("offline"));

    const added = openBox("new");
    added.text.value = "Landlord";
    const emptied = openBox("a");
    emptied.text.value = " \n";
    added.leave();
    emptied.leave();
    await settle();

    expect(listed.value).toMatchObject([
      { id: "new", text: "Landlord" },
      { id: "b", text: "Rent" },
    ]);
  });
});
