// Guards a voice note kept on the device: the only copy until the server has it.
import { generateDek } from "@journal/common";
import { effectScope, ref } from "vue";
import { beforeEach, expect, it, vi } from "vitest";

import { api, type Recording } from "./api";
import { putClip, type StoredClip } from "./clipStore";
import { useAuth } from "./composables/useAuth";
import { getDek } from "./keyStore";

const stored = vi.hoisted(() => new Map<string, StoredClip>());

vi.mock("./clipStore", () => ({
  putClip: vi.fn(async (clip: StoredClip) => stored.set(clip.id, clip)),
  deleteClip: vi.fn(async (id: string) => stored.delete(id)),
  listClips: vi.fn(async () => [...stored.values()]),
  clearClips: vi.fn(async () => stored.clear()),
}));
vi.mock("./keyStore", () => ({ getDek: vi.fn(), clearDek: vi.fn() }));
vi.mock("./shell", () => ({ hideListed: vi.fn() }));
vi.mock("./api", () => ({
  api: {
    auth: { logout: vi.fn() },
    recording: { list: vi.fn(async () => []), upload: vi.fn() },
  },
}));

const saved = { id: "saved", entry_id: "entry" } as Recording;

// As a fresh page load has it: nothing in memory.
const load = async () => {
  vi.resetModules();
  const { useRecordings } = await import("./composables/useRecordings");
  const { restoreClips } = await import("./restoreClips");
  const entry = effectScope().run(() => useRecordings(ref("entry")))!;

  return { entry, restoreClips };
};

const record = (entry: Awaited<ReturnType<typeof load>>["entry"]) => {
  const blob = new Blob(["sound"]);
  // A diary's strip, its rows already there.
  const rows = { entryId: "entry", answerId: undefined };
  return entry.uploadRecording(blob, "audio/webm", 1000, {
    target: "entry/body",
    place: { kind: "rows", ...rows },
    locate: () => Promise.resolve(rows),
  });
};

beforeEach(async () => {
  stored.clear();
  vi.mocked(api.recording.upload).mockReset();
  const dek = await generateDek();
  vi.mocked(getDek).mockResolvedValue(dek);
});

it("comes back after a reload, and is removed once sent", async () => {
  vi.mocked(api.recording.upload).mockRejectedValueOnce(new Error("offline"));
  await record((await load()).entry);
  const [kept] = [...stored.values()];

  vi.mocked(api.recording.upload).mockResolvedValue(saved);
  const { restoreClips } = await load();
  await restoreClips();

  await vi.waitFor(() => expect(stored.size).toBe(0));
  const [, sent] = vi.mocked(api.recording.upload).mock.lastCall!;
  expect(sent.id).toBe(kept!.id);
  expect(await sent.blob.text()).toBe("sound");
});

it("uploads when the store fails", async () => {
  vi.mocked(putClip).mockRejectedValueOnce(new Error("disk full"));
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
