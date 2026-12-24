// Guards transcribing: a run that should have stopped must not save text,
// and two must never run at once, each takes about 1 GB of a phone's memory.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";

import { api, type Recording } from "../api";
import { transcribe } from "../transcriber";
import { useRecordings } from "./useRecordings";

vi.mock("../api", () => ({
  api: {
    recording: {
      list: vi.fn(),
      audio: vi.fn(),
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
  mime_type: "audio/webm",
  duration_ms: 1000,
  created_at: "2026-12-24T10:00:00.000Z",
  prompt_response_id: null,
  transcript: null,
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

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
    expect(entry.error.value).toBe("No speech found");
  });
});
