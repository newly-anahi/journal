import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

import { api, type Recording } from "../api";
import { download } from "../download";
import { createEntryLists } from "../entryLists";
import { messageOf } from "../errors";
import { recordingFilename } from "../recordingFile";
import { transcribe } from "../transcriber";
import { useEntries } from "./useEntries";
import { useArrived } from "./usePage";
import {
  addUpload,
  discardUnsent,
  lastRecording,
  sendUpload,
  unsentUploads,
  type Destination,
  type UnsentRecording,
} from "./useUploads";

type Playing = { id: string; url: string };

/** `percent` is how much of the speech model has downloaded, null when not downloading. */
export type Transcription = { recordingId: string; percent: number | null };

// Every entry's unsent voice notes: each strip shows those with its `target`.
const unsentRecordings = computed(() =>
  unsentUploads.value.filter((item) => item.kind === "voice"),
);

// A clip sent late belongs where it was recorded. ISO strings in one zone.
const byRecordingTime = (list: Recording[]): Recording[] => {
  return list.sort((a, b) =>
    (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
};

/** Every entry's voice notes kept in memory. */
export const recordingLists = createEntryLists<Recording>(
  (entryId) => api.recording.list(entryId),
  { sort: byRecordingTime },
);

watch(
  lastRecording,
  (uploaded) => {
    if (uploaded) recordingLists.add(uploaded.entry_id, uploaded);
  },
  { flush: "sync" },
);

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
// The list is from memory at once when it is there, and asked for once there is
// an entry id.
export function useRecordings(entryId: Ref<string | undefined>) {
  const recordings = computed(() => recordingLists.listOf(entryId.value));
  // True once the entry's list loaded.
  const loaded = computed(() => recordingLists.isLoaded(entryId.value));
  const playing = ref<Playing | null>(null);
  // Why the list didn't load, until a load works. `error` is the actions'.
  const loadError = ref<string | null>(null);
  const error = ref<string | null>(null);
  // The target whose action produced `error`.
  const actionKey = ref<string>(targetKey(undefined));

  // The recording whose audio is being fetched.
  const fetching = ref<string | null>(null);
  // The last one started here, for leaving the entry.
  let ownAbort: AbortController | undefined;

  // Counts the times the page was left: a clip asked for before doesn't play.
  let timesLeft = 0;

  function stopPlaying() {
    if (playing.value) URL.revokeObjectURL(playing.value.url);
    playing.value = null;
  }

  function fail(what: string, e: unknown) {
    error.value = `${what}: ${messageOf(e)}`;
  }

  async function loadRecordings(id: string) {
    // Behind a list already shown, a failure says nothing.
    const isShown = recordingLists.isLoaded(id);
    try {
      await recordingLists.ask(id);
      if (entryId.value === id) loadError.value = null;
    } catch (e) {
      if (entryId.value === id && !isShown) loadError.value = messageOf(e);
    }
  }

  async function reload() {
    const id = entryId.value;
    if (id !== undefined) await recordingLists.ask(id);
  }

  /** The first load again, after it failed. */
  async function retryLoad() {
    if (entryId.value !== undefined) await loadRecordings(entryId.value);
  }

  function stopOwnTranscription() {
    if (ownAbort !== undefined && ownAbort === transcriptionAbort) {
      cancelTranscription();
    }
  }

  /** Uploads a new clip. Until that works it stays in `unsentRecordings`. */
  function uploadRecording(
    blob: Blob,
    mimeType: string,
    durationMs: number,
    strip: Destination,
  ) {
    error.value = null;

    return addUpload({
      ...strip,
      kind: "voice",
      id: crypto.randomUUID(),
      blob,
      mimeType,
      durationMs,
      recordedAt: new Date().toISOString(),
    });
  }

  async function playRecording(recording: Recording) {
    if (fetching.value !== null) return;

    fetching.value = recording.id;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);
    const asked = timesLeft;

    try {
      const blob = await api.recording.audio(recording.id, recording.mime_type);
      if (asked !== timesLeft) return;

      stopPlaying();
      playing.value = { id: recording.id, url: URL.createObjectURL(blob) };
    } catch (e) {
      fail("Voice note didn't play", e);
    } finally {
      fetching.value = null;
    }
  }

  async function downloadRecording(recording: Recording) {
    if (fetching.value !== null) return;

    fetching.value = recording.id;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);

    try {
      const blob = await api.recording.audio(recording.id, recording.mime_type);
      await download(recordingFilename(recording), blob);
    } catch (e) {
      fail("Voice note not downloaded", e);
    } finally {
      fetching.value = null;
    }
  }

  function replaceRecording(updated: Recording) {
    recordingLists.put(updated.entry_id, updated);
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
        fail("Not turned into text", e);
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
      fail("Text not removed", e);
    }
  }

  async function removeRecording(recording: Recording) {
    const id = recording.id;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);
    if (transcription.value?.recordingId === id) cancelTranscription();
    // Saved, but its reply was lost: sending it again would bring it back.
    discardUnsent(id);

    try {
      await api.recording.remove(id);
      if (playing.value?.id === id) stopPlaying();
      recordingLists.remove(recording.entry_id, id);
      // The day may hold nothing now.
      useEntries()
        .reloadEntries()
        .catch(() => {});
    } catch (e) {
      fail("Voice note not deleted", e);
    }
  }

  watch(
    entryId,
    (id) => {
      loadError.value = null;
      error.value = null;
      stopPlaying();
      stopOwnTranscription();
      if (id !== undefined) loadRecordings(id);
    },
    { immediate: true },
  );

  watch(useArrived(), (isHere) => {
    if (isHere) return;

    timesLeft += 1;
    stopPlaying();
    stopOwnTranscription();
  });

  onScopeDispose(() => {
    stopPlaying();
    stopOwnTranscription();
  });

  return {
    recordings,
    loaded,
    loadError,
    retryLoad,
    fetching,
    unsentRecordings,
    playing,
    error,
    actionKey,
    reload,
    uploadRecording,
    sendRecording: (clip: UnsentRecording) => sendUpload(clip),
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

// One entry's recordings, provided once for every strip under it.
export function provideRecordings(
  entryId: Ref<string | undefined>,
): EntryRecordings {
  const recordings = useRecordings(entryId);
  provide(recordingsKey, recordings);

  return recordings;
}

export function injectRecordings(): EntryRecordings {
  const recordings = inject(recordingsKey);
  if (!recordings)
    throw new Error("injectRecordings needs a provideRecordings above it");
  return recordings;
}
