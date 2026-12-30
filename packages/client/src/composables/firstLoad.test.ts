// Guards a list's first load: an older reply must not drop what was added while
// it was out, or it gets added twice.
import { describe, expect, it, vi } from "vitest";

import { api, type Note, type Recording, type Task } from "../api";
import { noteStrip } from "../notes";
import { useNotes } from "./useNotes";
import { useTasks } from "./useTasks";
import { addUpload } from "./useUploads";

vi.mock("../api", () => ({
  api: {
    task: { list: vi.fn(), create: vi.fn() },
    notes: { list: vi.fn() },
    recording: { uploadToNote: vi.fn() },
  },
}));

const added = { id: "added", text: "Milk" } as Task;

const clipNote: Note = {
  id: "note",
  text: "",
  has_recording: true,
  updated_at: "2026-12-29T10:00:00.000Z",
};

describe("a first load", () => {
  it("keeps a todo added while it was out", async () => {
    const older = Promise.withResolvers<Task[]>();
    vi.mocked(api.task.list)
      .mockReturnValueOnce(older.promise)
      .mockResolvedValue([added]);
    vi.mocked(api.task.create).mockResolvedValue(added);
    const { tasks, loaded, loadTasks, createTask } = useTasks();

    const loading = loadTasks();
    await createTask({ text: "Milk" });
    older.resolve([]);
    await loading;

    expect(tasks.value).toEqual([added]);
    expect(loaded.value).toBe(true);
  });

  it("keeps a note a clip made while it was out", async () => {
    const older = Promise.withResolvers<Note[]>();
    vi.mocked(api.notes.list)
      .mockReturnValueOnce(older.promise)
      .mockResolvedValue([clipNote]);
    vi.mocked(api.recording.uploadToNote).mockResolvedValue({
      id: "clip",
      entry_id: null,
      note_id: "note",
    } as Recording);
    const { listed, loaded, loadNotes } = useNotes();

    const loading = loadNotes();
    await addUpload({
      ...noteStrip("note"),
      kind: "voice",
      id: "clip",
      blob: new Blob(["sound"]),
      mimeType: "audio/webm",
      durationMs: 1000,
      recordedAt: "2026-12-29T10:00:00.000Z",
    });
    older.resolve([]);
    await loading;

    expect(listed.value.map((note) => note.id)).toEqual(["note"]);
    expect(loaded.value).toBe(true);
  });
});
