// Guards transcribing: a run that should have stopped must not save text,
// and two must never run at once, each takes about 1 GB of a phone's memory.
// Guards uploading: a clip exists nowhere else until the server has it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, effectScope, ref } from "vue";

import { api, type Recording } from "../api";
import { forgetMemory } from "../memory";
import { transcribe } from "../transcriber";
import { pageKey } from "./usePage";
import { useRecordings } from "./useRecordings";
import { type Destination, useUnsent } from "./useUploads";

vi.mock("../api", () => ({
  api: {
    recording: {
      list: vi.fn(),
      audio: vi.fn(),
      upload: vi.fn(),
      remove: vi.fn(),
      setTranscript: vi.fn(),
    },
  },
}));
vi.mock("../download", () => ({ download: vi.fn() }));
vi.mock("../transcriber", () => ({ transcribe: vi.fn() }));

const recording = (id: string): Recording => ({
  id,
  entry_id: "entry",
  note_id: null,
  mime_type: "audio/webm",
  duration_ms: 1000,
  created_at: "2026-12-24T10:00:00.000Z",
  prompt_response_id: null,
  transcript: null,
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

// The entry's diary strip, or an answer's.
const stripOf = (answerId?: string): Destination => {
  const rows = { entryId: "entry", answerId };

  return {
    target: answerId ?? "entry/body",
    place: { kind: "rows", ...rows },
    locate: () => Promise.resolve(rows),
  };
};

// Ignores the abort signal: the composable must not save even a late answer.
let finish: (text: string) => void;
let scopes: Array<ReturnType<typeof effectScope>> = [];

const openEntry = async () => {
  const scope = effectScope();
  scopes.push(scope);
  const entry = scope.run(() => useRecordings(ref("entry")))!;
  await settle();

  return { scope, entry };
};

const lastSignal = () => vi.mocked(transcribe).mock.lastCall![1]!.signal!;

beforeEach(() => {
  vi.resetAllMocks();
  forgetMemory();
  vi.mocked(api.recording.list).mockResolvedValue([
    recording("a"),
    recording("b"),
  ]);
  vi.mocked(api.recording.audio).mockResolvedValue(new Blob());
  vi.mocked(api.recording.setTranscript).mockImplementation(
    async (id, transcript) => ({ ...recording(id), transcript }),
  );
  vi.mocked(transcribe).mockImplementation(
    () => new Promise((resolve) => (finish = resolve)),
  );
});

afterEach(() => {
  scopes.forEach((scope) => scope.stop());
  scopes = [];
});

describe("loading", () => {
  it("keeps a load's failure through an action that works", async () => {
    vi.mocked(api.recording.list).mockRejectedValue(new Error("offline"));
    vi.mocked(api.recording.upload).mockResolvedValue(recording("new"));
    const { entry } = await openEntry();

    const body = stripOf();
    await entry.uploadRecording(new Blob(["sound"]), "audio/webm", 1000, body);

    expect(entry.loadError.value).toBe("offline");
  });
});

describe("playing", () => {
  it("doesn't start on a page left while its audio loaded", async () => {
    let arrive: (audio: Blob) => void;
    vi.mocked(api.recording.audio).mockImplementation(
      () => new Promise((resolve) => (arrive = resolve)),
    );
    const arrived = ref(true);
    const app = createApp({});
    app.provide(pageKey, { arrived, name: null, setIn: () => {} });
    const scope = effectScope();
    scopes.push(scope);
    const entry = app.runWithContext(() =>
      scope.run(() => useRecordings(ref("entry"))),
    )!;

    const playing = entry.playRecording(recording("a"));
    arrived.value = false;
    await settle();
    arrive!(new Blob());
    await playing;

    expect(entry.playing.value).toBeNull();
  });
});

describe("uploading", () => {
  const clip = new Blob(["sound"]);

  it("keeps a failed clip after leaving the entry, until a retry works", async () => {
    vi.mocked(api.recording.upload).mockRejectedValueOnce(new Error("offline"));
    const first = await openEntry();
    const strip = stripOf("answer");
    await first.entry.uploadRecording(clip, "audio/webm", 1000, strip);
    first.scope.stop();

    const { entry } = await openEntry();
    const unsent = entry.unsentRecordings.value.at(0)!;
    expect(unsent.error).toBe("offline");

    vi.mocked(api.recording.upload).mockResolvedValueOnce(recording("new"));
    await entry.sendRecording(unsent);

    expect(api.recording.upload).toHaveBeenLastCalledWith(
      "entry",
      expect.objectContaining({ id: unsent.id, blob: clip, durationMs: 1000 }),
      "answer",
    );
    expect(entry.unsentRecordings.value).toEqual([]);
    expect(entry.recordings.value.map((r) => r.id)).toEqual(["a", "b", "new"]);
  });

  it("sends each failed clip once when retried twice in a row", async () => {
    vi.mocked(api.recording.upload).mockRejectedValue(new Error("offline"));
    const { entry } = await openEntry();
    const body = stripOf();
    const answer = stripOf("answer");
    await entry.uploadRecording(clip, "audio/webm", 1000, body);
    await entry.uploadRecording(clip, "audio/webm", 2000, answer);

    vi.mocked(api.recording.upload).mockClear();
    vi.mocked(api.recording.upload).mockResolvedValue(recording("new"));
    const { failed, retryFailed } = useUnsent();
    await Promise.all([retryFailed(), retryFailed()]);

    const durations = vi
      .mocked(api.recording.upload)
      .mock.calls.map((call) => call[1].durationMs);
    expect(durations).toEqual([1000, 2000]);
    expect(failed.value).toEqual([]);
  });

  it("lists a clip uploaded while the entry is reopened and still loading", async () => {
    const uploaded = Promise.withResolvers<Recording>();
    vi.mocked(api.recording.upload).mockReturnValue(uploaded.promise);
    const first = await openEntry();
    const body = stripOf();
    const upload = first.entry.uploadRecording(clip, "audio/webm", 1000, body);
    first.scope.stop();
    // Reopened with nothing of it in memory.
    forgetMemory();

    const listed = Promise.withResolvers<Recording[]>();
    vi.mocked(api.recording.list).mockReturnValue(listed.promise);
    const { entry } = await openEntry();
    uploaded.resolve(recording("new"));
    await upload;
    listed.resolve([recording("a"), recording("b")]);
    await settle();

    expect(entry.recordings.value.map((r) => r.id)).toEqual(["a", "b", "new"]);
  });
});

describe("transcribing", () => {
  it("saves the trimmed text onto its recording", async () => {
    const { entry } = await openEntry();

    const run = entry.transcribeRecording(recording("a"));
    await settle();
    finish("  Hello there. \n");
    await run;

    expect(api.recording.setTranscript).toHaveBeenCalledWith(
      "a",
      "Hello there.",
    );
    expect(entry.recordings.value[0]!.transcript).toBe("Hello there.");
    expect(entry.transcription.value).toBeNull();
  });

  it("runs one at a time across entries", async () => {
    const first = await openEntry();
    const second = await openEntry();

    void first.entry.transcribeRecording(recording("a"));
    await second.entry.transcribeRecording(recording("b"));

    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(second.entry.transcription.value?.recordingId).toBe("a");
  });

  it("saves nothing after leaving the entry", async () => {
    const { scope, entry } = await openEntry();
    const run = entry.transcribeRecording(recording("a"));
    await settle();

    scope.stop();
    finish("Too late");
    await run;

    expect(lastSignal().aborted).toBe(true);
    expect(api.recording.setTranscript).not.toHaveBeenCalled();
    expect(entry.transcription.value).toBeNull();
  });

  it("keeps running when another entry is left", async () => {
    const first = await openEntry();
    const second = await openEntry();
    void first.entry.transcribeRecording(recording("a"));
    await settle();

    second.scope.stop();

    expect(lastSignal().aborted).toBe(false);
  });

  it("aborts when its recording is deleted, not another", async () => {
    const { entry } = await openEntry();
    const run = entry.transcribeRecording(recording("a"));
    await settle();

    await entry.removeRecording(recording("b"));
    expect(lastSignal().aborted).toBe(false);

    await entry.removeRecording(recording("a"));
    finish("Too late");
    await run;

    expect(lastSignal().aborted).toBe(true);
    expect(api.recording.setTranscript).not.toHaveBeenCalled();
    expect(entry.error.value).toBeNull();
  });

  it("saves nothing when no speech is found", async () => {
    const { entry } = await openEntry();

    const run = entry.transcribeRecording(recording("a"));
    await settle();
    finish("   ");
    await run;

    expect(api.recording.setTranscript).not.toHaveBeenCalled();
    expect(entry.error.value).toBe("Not turned into text: No speech found");
  });
});
