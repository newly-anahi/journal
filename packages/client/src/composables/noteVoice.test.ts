// Guards a note's voice notes and text against each other: clearing text must
// not take audio, a clip must not take text, a binned note must stay binned,
// and one with neither must not stay.
import { effectScope, ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, type Note, type Recording } from "../api";
import { forgetMemory } from "../memory";
import { noteStrip } from "../notes";
import { noteDrafts, useNoteBox, useNotes } from "./useNotes";
import { noteRecordingLists, useRecordings } from "./useRecordings";
import { addUpload, discardUnsent, unsentUploads } from "./useUploads";

vi.mock("../api", () => ({
  api: {
    notes: { list: vi.fn(), save: vi.fn(), remove: vi.fn() },
    recording: {
      list: vi.fn(),
      listForNote: vi.fn(),
      uploadToNote: vi.fn(),
      remove: vi.fn(),
    },
  },
}));

const { listed, reloadNotes } = useNotes();

const note = (id: string, text: string, has_recording = true): Note => ({
  id,
  text,
  has_recording,
  updated_at: "2026-12-27T10:00:00.000Z",
});

const clip = (id: string, noteId: string): Recording => ({
  id,
  entry_id: null,
  note_id: noteId,
  mime_type: "audio/webm",
  duration_ms: 1000,
  created_at: "2026-12-27T10:00:00.000Z",
  prompt_response_id: null,
  transcript: null,
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

const serverHolds = async (...notes: Note[]) => {
  vi.mocked(api.notes.list).mockResolvedValue(notes);
  await reloadNotes();
};

const openBox = (id: string) => {
  return effectScope().run(() => useNoteBox(id))!;
};

const record = (noteId: string, id: string) => {
  return addUpload({
    ...noteStrip(noteId),
    kind: "voice",
    id,
    blob: new Blob(["sound"]),
    mimeType: "audio/webm",
    durationMs: 1000,
    recordedAt: "2026-12-27T10:00:00.000Z",
  });
};

const ids = () => listed.value.map((each) => each.id);

beforeEach(async () => {
  vi.resetAllMocks();
  forgetMemory();
  noteDrafts.keys().forEach(noteDrafts.discard);
  unsentUploads.value.forEach((item) => discardUnsent(item.id));
  vi.mocked(api.recording.listForNote).mockResolvedValue([]);
  await serverHolds();
});

describe("a note's text cleared", () => {
  it("is saved blank, never binned, while it has a voice note", async () => {
    await serverHolds(note("cleared", "Films"));
    vi.mocked(api.notes.save).mockResolvedValue(note("cleared", ""));
    const box = openBox("cleared");

    box.text.value = "";
    await noteDrafts.flush("cleared");

    expect(api.notes.save).toHaveBeenCalledExactlyOnceWith("cleared", "");
    expect(api.notes.remove).not.toHaveBeenCalled();
    expect(ids()).toEqual(["cleared"]);
  });
});

describe("a clip sent", () => {
  it("leaves the note's text, stored and typed", async () => {
    await serverHolds(note("kept", "Films", false));
    vi.mocked(api.recording.uploadToNote).mockResolvedValue(clip("a", "kept"));
    vi.mocked(api.notes.list).mockReturnValue(new Promise(() => {}));
    const box = openBox("kept");
    box.text.value = "Films\nAlien";

    await record("kept", "a");

    expect(api.notes.save).not.toHaveBeenCalled();
    expect(box.text.value).toBe("Films\nAlien");
    expect(listed.value).toMatchObject([{ id: "kept", text: "Films\nAlien" }]);
    noteDrafts.discard("kept");
    expect(listed.value).toMatchObject([{ id: "kept", text: "Films" }]);
  });

  it("lists a new note of voice alone, sent or not", async () => {
    vi.mocked(api.recording.uploadToNote).mockRejectedValueOnce(
      new Error("offline"),
    );

    await record("voice", "b");
    expect(ids()).toEqual(["voice"]);

    vi.mocked(api.recording.uploadToNote).mockResolvedValue(clip("b", "voice"));
    vi.mocked(api.notes.list).mockResolvedValue([note("voice", "")]);
    await record("voice", "b2");

    expect(ids()).toEqual(["voice"]);
  });
});

describe("a binned note", () => {
  it("drops its unsent clips, and any that stops late", async () => {
    vi.mocked(api.recording.uploadToNote).mockRejectedValue(new Error("no"));
    await record("binned", "c");

    openBox("binned").remove();
    await record("binned", "late");
    await noteDrafts.flush("binned");

    expect(unsentUploads.value).toEqual([]);
    expect(api.recording.uploadToNote).toHaveBeenCalledTimes(1);
    expect(api.notes.remove).toHaveBeenCalledExactlyOnceWith("binned");
    expect(api.notes.save).not.toHaveBeenCalled();
    expect(ids()).toEqual([]);
  });

  it("is gone whether its upload or its delete reaches the server last", async () => {
    let held: boolean | undefined;
    vi.mocked(api.notes.remove).mockImplementation(async () => {
      held = false;
    });
    const uploaded = Promise.withResolvers<Recording>();
    vi.mocked(api.recording.uploadToNote).mockReturnValue(uploaded.promise);
    const sent = record("sending", "d");
    await settle();

    openBox("sending").remove();
    await settle();
    // At once, so closing the app now doesn't lose it.
    expect(api.notes.remove).toHaveBeenCalledExactlyOnceWith("sending");

    // The upload lands after that delete, making the note again.
    held = true;
    uploaded.resolve(clip("d", "sending"));
    await sent;
    await noteDrafts.flush("sending");

    expect(held).toBe(false);
    expect(ids()).toEqual([]);
  });
});

describe("a voice note deleted", () => {
  const removeClip = async (noteId: string) => {
    const entry = effectScope().run(() =>
      useRecordings(ref(noteId), noteRecordingLists),
    )!;
    await settle();
    await entry.removeRecording(clip("e", noteId));
    await settle();
  };

  it("takes a blank note along, by a blank save", async () => {
    await serverHolds(note("empty", ""));
    // The server found no other: nothing comes back.
    vi.mocked(api.notes.save).mockResolvedValue(undefined);

    await removeClip("empty");

    expect(api.notes.save).toHaveBeenCalledExactlyOnceWith("empty", "");
    expect(api.notes.remove).not.toHaveBeenCalled();
    expect(ids()).toEqual([]);
  });

  it("leaves a note with text alone", async () => {
    await serverHolds(note("full", "Films"));

    await removeClip("full");

    expect(api.notes.save).not.toHaveBeenCalled();
    expect(api.notes.remove).not.toHaveBeenCalled();
  });
});
