import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  shallowReactive,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

import { api, type Recording } from "../api";
import { download } from "../download";
import { messageOf } from "../errors";
import { recordingFilename } from "../recordingFile";
import { createReload } from "../reload";
import { transcribe } from "../transcriber";

type Playing = { id: string; url: string };

/** `percent` is how much of the speech model has downloaded, null when not downloading. */
export type Transcription = { recordingId: string; percent: number | null };

/** A clip the server doesn't have yet, in memory only. */
export type UnsentRecording = {
  id: string;
  entryId: string;
  /** Undefined = a recording of the entry's journal body. */
  promptResponseId: string | undefined;
  blob: Blob;
  mimeType: string;
  durationMs: number;
  recordedAt: string;
  /** Why the last upload failed, null while one is running. */
  error: string | null;
};

// Every entry's unsent clips by id, so leaving the entry doesn't drop one.
const unsent = shallowReactive(new Map<string, UnsentRecording>());
// The latest clip uploaded, for the entries on screen.
const lastUploaded = shallowRef<Recording>();

const sendRecording = async (clip: UnsentRecording): Promise<void> => {
  unsent.set(clip.id, { ...clip, error: null });

  try {
    lastUploaded.value = await api.recording.upload(
      clip.entryId,
      clip.blob,
      clip.mimeType,
      clip.durationMs,
      clip.promptResponseId,
    );
    unsent.delete(clip.id);
  } catch (e) {
    unsent.set(clip.id, { ...clip, error: messageOf(e) });
  }
};

// Every entry's clips whose last upload failed.
const failed = computed(() =>
  [...unsent.values()].filter((clip) => clip.error !== null),
);

// Together: each leaves `failed` at once, so a second tap can't send it again.
const retryFailed = async (): Promise<void> => {
  await Promise.all(failed.value.map(sendRecording));
};

// Failed or still being sent.
const unsentCount = computed(() => unsent.size);

export function useUnsentRecordings() {
  return { failed, unsentCount, retryFailed };
}

const discardUnsent = (id: string): void => {
  unsent.delete(id);
};

// One at a time for the whole app: each run takes around 1 GB of memory.
const transcription = ref<Transcription | null>(null);
let transcriptionAbort: AbortController | undefined;

const cancelTranscription = (): void => {
  transcriptionAbort?.abort();
  transcriptionAbort = undefined;
  transcription.value = null;
};

/** Identifies one target (the body, or a prompt) so a strip shows only its own status. */
export const targetKey = (promptResponseId: string | null | undefined) => {
  return promptResponseId ?? "body";
};

// One entry's recordings, body and prompts together. Revokes the playing clip's
// object URL when another clip replaces it or the owner unmounts.
// State is per entry, except the clips not yet sent.
export function useRecordings(entryId: Ref<string>) {
  const recordings = ref<Recording[]>([]);
  const playing = ref<Playing | null>(null);
  const error = ref<string | null>(null);
  // The target whose action produced `error`.
  const actionKey = ref<string>(targetKey(undefined));

  const unsentRecordings = computed(() =>
    [...unsent.values()].filter((clip) => clip.entryId === entryId.value),
  );

  // A second tap mustn't start a second save.
  let downloading = false;
  // The last one started here, for leaving the entry.
  let ownAbort: AbortController | undefined;

  function stopPlaying() {
    if (playing.value) URL.revokeObjectURL(playing.value.url);
    playing.value = null;
  }

  function fail(e: unknown) {
    error.value = messageOf(e);
  }

  async function loadRecordings() {
    error.value = null;

    try {
      const listed = await api.recording.list(entryId.value);
      const listedIds = new Set(listed.map((r) => r.id));

      // A clip uploaded during the load may be missing from its answer.
      const uploaded = recordings.value.filter((r) => !listedIds.has(r.id));
      recordings.value = [...listed, ...uploaded];
    } catch (e) {
      fail(e);
    }
  }

  const reload = createReload(recordings, () =>
    api.recording.list(entryId.value),
  );

  watch(
    lastUploaded,
    (uploaded) => {
      if (uploaded?.entry_id !== entryId.value) return;

      // The entry's list may have loaded it already.
      const known = recordings.value.some((r) => r.id === uploaded.id);
      if (!known) recordings.value.push(uploaded);
    },
    { flush: "sync" },
  );

  /**
   * Uploads a new clip, for the entry's journal body without a
   * `promptResponseId`. Until that works it stays in `unsentRecordings`.
   */
  function uploadRecording(
    blob: Blob,
    mimeType: string,
    durationMs: number,
    promptResponseId?: string,
  ) {
    error.value = null;

    return sendRecording({
      id: crypto.randomUUID(),
      entryId: entryId.value,
      promptResponseId,
      blob,
      mimeType,
      durationMs,
      recordedAt: new Date().toISOString(),
      error: null,
    });
  }

  async function playRecording(recording: Recording) {
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);

    try {
      const blob = await api.recording.audio(recording.id, recording.mime_type);
      stopPlaying();
      playing.value = { id: recording.id, url: URL.createObjectURL(blob) };
    } catch (e) {
      fail(e);
    }
  }

  async function downloadRecording(recording: Recording) {
    if (downloading) return;

    downloading = true;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);

    try {
      const blob = await api.recording.audio(recording.id, recording.mime_type);
      await download(recordingFilename(recording), blob);
    } catch (e) {
      fail(e);
    } finally {
      downloading = false;
    }
  }

  function replaceRecording(updated: Recording) {
    recordings.value = recordings.value.map((r) =>
      r.id === updated.id ? updated : r,
    );
  }

  async function transcribeRecording(recording: Recording) {
    if (transcription.value !== null) return;

    const recordingId = recording.id;
    const controller = new AbortController();
    const { signal } = controller;
    transcriptionAbort = controller;
    ownAbort = controller;
    transcription.value = { recordingId, percent: null };
    error.value = null;

    try {
      const blob = await api.recording.audio(recordingId, recording.mime_type);
      signal.throwIfAborted();

      const heard = await transcribe(blob, {
        signal,
        onProgress: (percent) => {
          if (!signal.aborted) transcription.value = { recordingId, percent };
        },
      });
      signal.throwIfAborted();

      const text = heard.trim();
      if (text === "") throw new Error("No speech found");

      const updated = await api.recording.setTranscript(recordingId, text);
      replaceRecording(updated);
    } catch (e) {
      if (!signal.aborted) {
        actionKey.value = targetKey(recording.prompt_response_id);
        fail(e);
      }
    } finally {
      if (transcriptionAbort === controller) cancelTranscription();
    }
  }

  async function removeTranscript(recording: Recording) {
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);

    try {
      const updated = await api.recording.setTranscript(recording.id, null);
      replaceRecording(updated);
    } catch (e) {
      fail(e);
    }
  }

  async function removeRecording(recording: Recording) {
    const id = recording.id;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);
    if (transcription.value?.recordingId === id) cancelTranscription();

    try {
      await api.recording.remove(id);
      if (playing.value?.id === id) stopPlaying();
      recordings.value = recordings.value.filter((r) => r.id !== id);
    } catch (e) {
      fail(e);
    }
  }

  loadRecordings();
  onScopeDispose(() => {
    stopPlaying();
    if (ownAbort !== undefined && ownAbort === transcriptionAbort) {
      cancelTranscription();
    }
  });

  return {
    recordings,
    unsentRecordings,
    playing,
    error,
    actionKey,
    reload,
    uploadRecording,
    sendRecording,
    discardUnsent,
    playRecording,
    downloadRecording,
    removeRecording,
    transcription,
    transcribeRecording,
    cancelTranscription,
    removeTranscript,
  };
}

export type EntryRecordings = ReturnType<typeof useRecordings>;

const recordingsKey: InjectionKey<EntryRecordings> = Symbol("entryRecordings");

// EntryDetail provides one entry's recordings; every VoiceNotes under it reads them.
export function provideRecordings(entryId: Ref<string>): EntryRecordings {
  const recordings = useRecordings(entryId);
  provide(recordingsKey, recordings);

  return recordings;
}

export function injectRecordings(): EntryRecordings {
  const recordings = inject(recordingsKey);
  if (!recordings) throw new Error("VoiceNotes needs EntryDetail's recordings");
  return recordings;
}
