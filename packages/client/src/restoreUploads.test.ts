// Guards voice notes and photos kept on the device: the only copy until the
// server has them.
import { encryptBytes, generateDek } from "@journal/common";
import { effectScope, nextTick, ref, watch } from "vue";
import { beforeEach, expect, it, vi } from "vitest";

import { api, type Photo, type Recording } from "./api";
import {
  getUpload,
  listUploadIds,
  putUpload,
  type StoredUpload,
} from "./uploadStore";
import { useAuth } from "./composables/useAuth";
import { getDek } from "./keyStore";
import { noteStrip } from "./notes";

const stored = vi.hoisted(() => new Map<string, StoredUpload>());

vi.mock("./uploadStore", () => ({
  putUpload: vi.fn(async (item: StoredUpload) => stored.set(item.id, item)),
  deleteUpload: vi.fn(async (id: string) => stored.delete(id)),
  listUploadIds: vi.fn(async () => [...stored.keys()]),
  getUpload: vi.fn(async (id: string) => stored.get(id)),
  clearUploads: vi.fn(async () => stored.clear()),
}));
vi.mock("./keyStore", () => ({ getDek: vi.fn(), clearDek: vi.fn() }));
vi.mock("./shell", () => ({
  hideListed: vi.fn(),
  removeWidgetCopy: vi.fn(),
}));
vi.mock("./api", () => ({
  api: {
    auth: { logout: vi.fn() },
    recording: {
      list: vi.fn(async () => []),
      upload: vi.fn(),
      uploadToNote: vi.fn(),
    },
    notes: { list: vi.fn(async () => []) },
    photo: {
      list: vi.fn(async () => []),
      upload: vi.fn(),
      image: vi.fn(),
      remove: vi.fn(),
    },
  },
}));

const saved = {
  id: "saved",
  entry_id: "entry",
  note_id: null,
} as Recording;

const savedPhoto = { id: "saved", entry_id: "entry" } as Photo;

// A diary's strip, its rows already there.
const rows = { entryId: "entry", answerId: undefined };
const strip = {
  target: "entry/body",
  place: { kind: "rows" as const, ...rows },
  locate: () => Promise.resolve(rows),
};

// As a fresh page load has it: nothing in memory.
const load = async () => {
  vi.resetModules();
  const { useRecordings } = await import("./composables/useRecordings");
  const { restoreUploads } = await import("./restoreUploads");
  const { usePhotos } = await import("./composables/usePhotos");
  const uploads = await import("./composables/useUploads");
  const kept = await import("./keptUploads");
  const connection = await import("./connection");
  const scope = effectScope();
  const entry = scope.run(() => useRecordings(ref("entry")))!;
  const photos = scope.run(() => usePhotos(ref("entry"), strip))!;

  return { entry, photos, uploads, kept, connection, restoreUploads };
};

const record = (entry: Awaited<ReturnType<typeof load>>["entry"]) => {
  const blob = new Blob(["sound"]);
  return entry.uploadRecording(blob, "audio/webm", 1000, strip);
};

const pick = (
  uploads: Awaited<ReturnType<typeof load>>["uploads"],
  id: string,
  pickedAt = "2026-12-27T10:00:00.000Z",
) => {
  const blob = new Blob([id], { type: "image/jpeg" });
  return uploads.addUpload({ ...strip, kind: "photo", id, blob, pickedAt });
};

beforeEach(async () => {
  stored.clear();
  vi.mocked(api.recording.upload).mockReset();
  vi.mocked(api.photo.upload).mockReset();
  vi.mocked(api.photo.remove).mockReset();
  const dek = await generateDek();
  vi.mocked(getDek).mockResolvedValue(dek);
});

it("comes back after a reload, and is removed once sent", async () => {
  vi.mocked(api.recording.upload).mockRejectedValueOnce(new Error("offline"));
  await record((await load()).entry);
  const [kept] = [...stored.values()];

  vi.mocked(api.recording.upload).mockResolvedValue(saved);
  const { restoreUploads } = await load();
  await restoreUploads();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  const [, sent] = vi.mocked(api.recording.upload).mock.lastCall!;
  expect(sent.id).toBe(kept!.id);
  expect(await sent.blob.text()).toBe("sound");
});

it("sends a note's clip to its note after a reload", async () => {
  vi.mocked(api.recording.uploadToNote).mockRejectedValueOnce(
    new Error("offline"),
  );
  const first = await load();
  const blob = new Blob(["sound"]);
  await first.entry.uploadRecording(blob, "audio/webm", 1000, noteStrip("n"));

  vi.mocked(api.recording.uploadToNote).mockResolvedValue(saved);
  const { restoreUploads } = await load();
  await restoreUploads();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  const [noteId, sent] = vi.mocked(api.recording.uploadToNote).mock.lastCall!;
  expect(noteId).toBe("n");
  expect(await sent.blob.text()).toBe("sound");
  expect(api.recording.upload).not.toHaveBeenCalled();
});

it("drops a binned note's clip read after the bin", async () => {
  vi.mocked(api.recording.uploadToNote).mockRejectedValueOnce(
    new Error("offline"),
  );
  const first = await load();
  const blob = new Blob(["sound"]);
  await first.entry.uploadRecording(blob, "audio/webm", 1000, noteStrip("n"));

  vi.mocked(api.recording.uploadToNote).mockClear().mockResolvedValue(saved);
  const { restoreUploads, uploads } = await load();
  uploads.binNoteUploads("n");
  await restoreUploads();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  expect(uploads.unsentUploads.value).toEqual([]);
  expect(api.recording.uploadToNote).not.toHaveBeenCalled();
});

it("uploads when the store fails", async () => {
  vi.mocked(putUpload).mockRejectedValueOnce(new Error("disk full"));
  vi.mocked(api.recording.upload).mockResolvedValue(saved);
  const { entry } = await load();

  await record(entry);

  expect(api.recording.upload).toHaveBeenCalledTimes(1);
  expect(entry.unsentRecordings.value).toEqual([]);
});

it("is dropped by Lock", async () => {
  vi.mocked(api.recording.upload).mockRejectedValue(new Error("offline"));
  await record((await load()).entry);
  expect(stored.size).toBe(1);
  vi.stubGlobal("window", {
    location: { origin: "http://journal.test", assign: vi.fn() },
  });

  await useAuth().lock();

  expect(stored.size).toBe(0);
  vi.unstubAllGlobals();
});

it("sends a kept photo and voice note once each after a reload", async () => {
  vi.mocked(api.recording.upload).mockRejectedValueOnce(new Error("offline"));
  vi.mocked(api.photo.upload).mockRejectedValueOnce(new Error("offline"));
  const first = await load();
  await record(first.entry);
  await pick(first.uploads, "photo");
  expect(stored.size).toBe(2);

  vi.mocked(api.recording.upload).mockClear().mockResolvedValue(saved);
  vi.mocked(api.photo.upload).mockClear().mockResolvedValue(savedPhoto);
  const { restoreUploads } = await load();
  await restoreUploads();
  await restoreUploads();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  expect(api.recording.upload).toHaveBeenCalledTimes(1);
  expect(api.photo.upload).toHaveBeenCalledTimes(1);
  const [, sent] = vi.mocked(api.photo.upload).mock.lastCall!;
  expect(sent.pickedAt).toBe("2026-12-27T10:00:00.000Z");
  expect(await sent.blob.text()).toBe("photo");
});

it("sends a photo once when Try again is tapped twice", async () => {
  vi.mocked(api.photo.upload).mockRejectedValueOnce(new Error("offline"));
  const { uploads } = await load();
  await pick(uploads, "photo");

  vi.mocked(api.photo.upload).mockClear().mockResolvedValue(savedPhoto);
  const { retryFailed } = uploads.useUnsent();
  await Promise.all([retryFailed(), retryFailed()]);

  expect(api.photo.upload).toHaveBeenCalledTimes(1);
});

it("reads a clip stored without a kind as a voice note", async () => {
  const audio = new TextEncoder().encode("sound");
  stored.set("old", {
    id: "old",
    mimeType: "audio/webm",
    durationMs: 1000,
    recordedAt: "2026-12-20T10:00:00.000Z",
    place: { kind: "rows", ...rows },
    audio: await encryptBytes((await getDek())!, audio),
  });
  vi.mocked(api.recording.upload).mockResolvedValue(saved);

  const { restoreUploads } = await load();
  await restoreUploads();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  const [, sent] = vi.mocked(api.recording.upload).mock.lastCall!;
  expect(sent.id).toBe("old");
  expect(await sent.blob.text()).toBe("sound");
  expect(api.photo.upload).not.toHaveBeenCalled();
});

it("doesn't bring back a deleted photo whose reply was lost", async () => {
  vi.mocked(api.photo.upload).mockRejectedValue(new Error("offline"));
  const { photos, uploads } = await load();
  await pick(uploads, "photo");

  await photos.removePhoto("photo");

  await vi.waitFor(() => expect(stored.size).toBe(0));
  expect(api.photo.remove).toHaveBeenCalledWith("photo");
  expect(photos.items.value).toEqual([]);

  vi.mocked(api.photo.upload).mockClear();
  await uploads.useUnsent().retryFailed();
  expect(api.photo.upload).not.toHaveBeenCalled();
});

it("sends photos one at a time", async () => {
  const first = Promise.withResolvers<Photo>();
  vi.mocked(api.photo.upload)
    .mockReturnValueOnce(first.promise)
    .mockResolvedValue(savedPhoto);
  const { uploads } = await load();

  const sent = Promise.all([pick(uploads, "a"), pick(uploads, "b")]);
  await vi.waitFor(() => expect(api.photo.upload).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(api.photo.upload).toHaveBeenCalledTimes(1);

  first.resolve(savedPhoto);
  await sent;
  expect(api.photo.upload).toHaveBeenCalledTimes(2);
});

it("sends a voice note before the photos that failed first", async () => {
  vi.mocked(api.recording.upload).mockRejectedValueOnce(new Error("offline"));
  vi.mocked(api.photo.upload).mockRejectedValue(new Error("offline"));
  const first = await load();
  await pick(first.uploads, "a", "2020-01-01T10:00:00.000Z");
  await pick(first.uploads, "b", "2020-01-01T10:00:00.001Z");
  await record(first.entry);

  const sent: string[] = [];
  vi.mocked(api.recording.upload).mockImplementation(async () => {
    sent.push("voice note");
    return saved;
  });
  vi.mocked(api.photo.upload).mockImplementation(async (_, photo) => {
    sent.push(photo.id);
    return savedPhoto;
  });
  const { restoreUploads } = await load();
  await restoreUploads();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  expect(sent).toEqual(["voice note", "a", "b"]);
});

it("counts a round's waiting files as on their way, not failed", async () => {
  vi.mocked(api.photo.upload).mockRejectedValue(new Error("offline"));
  const { uploads, connection } = await load();
  await Promise.all(["a", "b", "c"].map((id) => pick(uploads, id)));
  const { failed, resending, discardUnsent } = uploads.useUnsent();
  const ids = (items: typeof failed.value) => items.map((item) => item.id);

  const first = Promise.withResolvers<Photo>();
  vi.mocked(api.photo.upload)
    .mockClear()
    .mockReturnValueOnce(first.promise)
    .mockRejectedValue(new Error("offline"));
  connection.markUnreachable();
  await nextTick();
  connection.markReachable();
  await vi.waitFor(() => expect(api.photo.upload).toHaveBeenCalled());

  expect(ids(failed.value)).toEqual([]);
  expect(ids(resending.value)).toEqual(["a", "b", "c"]);

  discardUnsent("b");
  first.resolve(savedPhoto);
  await vi.waitFor(() => expect(ids(failed.value)).toEqual(["c"]));

  expect(ids(resending.value)).toEqual([]);
  expect(api.photo.upload).toHaveBeenCalledTimes(2);
});

it("tries one photo with the server unreachable, and all once back", async () => {
  const { uploads, connection } = await load();
  vi.mocked(api.photo.upload).mockImplementation(async () => {
    // Slow to give up, so the others are in line by then.
    await new Promise((resolve) => setTimeout(resolve, 20));
    connection.markUnreachable();
    throw new Error(connection.UNREACHABLE_MESSAGE);
  });
  const { failed, retryFailed } = uploads.useUnsent();

  await Promise.all(["a", "b", "c"].map((id) => pick(uploads, id)));

  expect(api.photo.upload).toHaveBeenCalledTimes(1);
  expect(failed.value.map((item) => item.error)).toEqual(
    Array(3).fill(connection.UNREACHABLE_MESSAGE),
  );

  // Try again still tests the connection.
  await retryFailed();
  expect(api.photo.upload).toHaveBeenCalledTimes(2);

  vi.mocked(api.photo.upload).mockClear().mockResolvedValue(savedPhoto);
  connection.markReachable();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  expect(api.photo.upload).toHaveBeenCalledTimes(3);
});

// Three kept voice notes, by id, the second's audio as given.
const storeThree = async (second?: Uint8Array<ArrayBuffer>) => {
  const sound = new TextEncoder().encode("sound");
  const audio = await encryptBytes((await getDek())!, sound);
  ["a", "b", "c"].forEach((id) => {
    stored.set(id, {
      id,
      mimeType: "audio/webm",
      durationMs: 1000,
      recordedAt: "2026-12-20T10:00:00.000Z",
      place: { kind: "rows", ...rows },
      audio: id === "b" ? (second ?? audio) : audio,
    });
  });
};

it("reads the kept ones one at a time", async () => {
  await storeThree();
  const second = Promise.withResolvers<StoredUpload | undefined>();
  vi.mocked(getUpload)
    .mockClear()
    .mockImplementationOnce(async (id) => stored.get(id))
    .mockReturnValueOnce(second.promise);
  const { kept } = await load();

  const read = kept.readKeptUploads();
  expect(kept.isUncounted.value).toBe(true);
  await vi.waitFor(() => expect(getUpload).toHaveBeenCalledTimes(2));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(getUpload).toHaveBeenCalledTimes(2);
  expect(kept.isUncounted.value).toBe(true);

  second.resolve(stored.get("b"));
  expect(await read).toHaveLength(3);
  expect(kept.isUncounted.value).toBe(false);
});

it("has the kept ones waiting by the time they count as read", async () => {
  vi.mocked(api.recording.upload).mockRejectedValue(new Error("offline"));
  await storeThree();
  const { kept, uploads, restoreUploads } = await load();
  // As Lock's question watches it.
  const waiting: number[] = [];
  watch(kept.isUncounted, (isUncounted) => {
    if (!isUncounted) waiting.push(uploads.unsentUploads.value.length);
  });

  await restoreUploads();
  await nextTick();

  expect(waiting).toEqual([3]);
});

it("brings back the rest, and counts one it can't read", async () => {
  await storeThree(new Uint8Array([1, 2, 3]));
  const { kept } = await load();

  const read = await kept.readKeptUploads();

  expect(read.map((upload) => upload.id)).toEqual(["a", "c"]);
  expect(kept.unreadable.value).toEqual({ notes: 1, photos: 0 });
  expect(kept.isUncounted.value).toBe(false);
});

it("doesn't count one sent or deleted since the listing", async () => {
  await storeThree();
  vi.mocked(getUpload).mockResolvedValueOnce(undefined);
  const { kept } = await load();

  expect(await kept.readKeptUploads()).toHaveLength(2);
  expect(kept.unreadable.value).toEqual({ notes: 0, photos: 0 });
  expect(kept.isUncounted.value).toBe(false);
});

it("says it couldn't count them when the list can't be read", async () => {
  vi.mocked(listUploadIds).mockRejectedValueOnce(new Error("broken"));
  const { kept } = await load();

  expect(await kept.readKeptUploads()).toEqual([]);
  expect(kept.isUncounted.value).toBe(true);
});
