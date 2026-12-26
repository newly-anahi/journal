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

import { api, type NewRecording, type Recording } from "../api";
import { unreachable } from "../connection";
import { download } from "../download";
import { messageOf } from "../errors";
import {
  clipWritten,
  forgetClip,
  keepClip,
  type ClipPlace,
} from "../keptClips";
import { createKeyedQueue } from "../keyedQueue";
import { recordingFilename } from "../recordingFile";
import { createReload } from "../reload";
import { transcribe } from "../transcriber";
import { markAnswered, useEntries } from "./useEntries";

type Playing = { id: string; url: string };

/** `percent` is how much of the speech model has downloaded, null when not downloading. */
export type Transcription = { recordingId: string; percent: number | null };

/** One strip of clips: its name, and the rows a clip of it uploads to. */
export type RecordingStrip = {
  target: string;
  place: ClipPlace;
  /** An undefined `answerId` is the entry's journal body. */
  locate: () => Promise<{ entryId: string; answerId: string | undefined }>;
};

/** A clip the server doesn't have yet. */
export type UnsentRecording = RecordingStrip &
  NewRecording & {
    /** Why the last upload failed, null while one is running. */
    error: string | null;
    /** Whether the upload running follows a failed one. */
    resending: boolean;
    /** Whether the server said its page or question isn't there. */
    gone: boolean;
  };

// Every entry's unsent clips by id, so leaving the entry doesn't drop one.
const unsent = shallowReactive(new Map<string, UnsentRecording>());
// The latest clip uploaded, for the entries on screen.
const lastUploaded = shallowRef<Recording>();

const uploadClip = async (clip: UnsentRecording): Promise<void> => {
  unsent.set(clip.id, {
    ...clip,
    error: null,
    resending: clip.error !== null,
  });

  try {
    // Stored first, so closing the app mid-upload doesn't lose it.
    await clipWritten(clip.id);
    if (!unsent.has(clip.id)) return;

    const { entryId, answerId } = await clip.locate();
    lastUploaded.value = await api.recording.upload(entryId, clip, answerId);
    markAnswered(entryId);
    unsent.delete(clip.id);
    forgetClip(clip.id);
  } catch (e) {
    // Discarded meanwhile: nothing to bring back.
    if (unsent.has(clip.id)) {
      const status = e instanceof Error && "status" in e ? e.status : undefined;
      const gone = status === 404 || status === 409;
      unsent.set(clip.id, { ...clip, error: messageOf(e), gone });
    }
  }
};

// The uploads running, by clip id.
const sending = new Map<string, Promise<void>>();

const sendRecording = (clip: UnsentRecording): Promise<void> => {
  const running = sending.get(clip.id);
  if (running) return running;

  const sent = uploadClip(clip).finally(() => sending.delete(clip.id));
  sending.set(clip.id, sent);
  return sent;
};

const clipsUnder = (prefix: string): UnsentRecording[] => {
  return [...unsent.values()].filter((clip) => clip.target.startsWith(prefix));
};

/**
 * Sends every waiting clip whose target starts with `prefix`, and waits for
 * them. Resolves to how many are still unsaved.
 */
export const sendClipsOf = async (prefix: string): Promise<number> => {
  await Promise.all(clipsUnder(prefix).map(sendRecording));

  return clipsUnder(prefix).length;
};

const discardUnsent = (id: string): void => {
  unsent.delete(id);
  forgetClip(id);
};

// Every entry's clips whose last upload failed.
const failed = computed(() =>
  [...unsent.values()].filter((clip) => clip.error !== null),
);

// Together: each leaves `failed` at once, so a second tap can't send it again.
const retryFailed = async (): Promise<void> => {
  await Promise.all(failed.value.map(sendRecording));
};

// Failed clips being sent again.
const resending = computed(() =>
  [...unsent.values()].filter((clip) => clip.error === null && clip.resending),
);

// Once the server is reachable: one at a time, in the order recorded.
const resendFailed = async (): Promise<void> => {
  const inOrder = [...failed.value].sort((a, b) =>
    a.recordedAt.localeCompare(b.recordedAt),
  );

  for (const { id } of inOrder) {
    // Deleted while an earlier one was going out: not in the map.
    const clip = unsent.get(id);
    if (clip) await sendRecording(clip);
  }
};

// A round asked for during another waits for it.
const resendRounds = createKeyedQueue();

watch(unreachable, (isUnreachable) => {
  if (!isUnreachable) resendRounds("failed", resendFailed);
});

/** Puts clips kept from before back as waiting, and sends them. */
export const restoreUnsent = (
  clips: Array<RecordingStrip & NewRecording>,
): void => {
  clips.forEach((clip) => {
    if (unsent.has(clip.id)) return;

    const error = "Waiting to be sent";
    unsent.set(clip.id, { ...clip, error, resending: false, gone: false });
  });

  resendRounds("failed", resendFailed);
};

// Clips no screen may show any more.
const gone = computed(() => [...unsent.values()].filter((clip) => clip.gone));

// Every strip's: each shows those with its `target`.
const unsentRecordings = computed(() => [...unsent.values()]);

// Failed or still being sent.
const unsentCount = computed(() => unsent.size);

export function useUnsentRecordings() {
  return {
    failed,
    resending,
    gone,
    unsentCount,
    retryFailed,
    sendRecording,
    discardUnsent,
  };
}

// A clip sent late belongs where it was recorded. ISO strings in one zone.
const byRecordingTime = (list: Recording[]): Recording[] => {
  return list.sort((a, b) =>
    (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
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
// State is per entry, except the clips not yet sent. Loads once there is an
// entry id, and empties itself when it goes.
export function useRecordings(entryId: Ref<string | undefined>) {
  const recordings = ref<Recording[]>([]);
  // True once the entry's list loaded.
  const loaded = ref(false);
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

  function stopPlaying() {
    if (playing.value) URL.revokeObjectURL(playing.value.url);
    playing.value = null;
  }

  function fail(what: string, e: unknown) {
    error.value = `${what}: ${messageOf(e)}`;
  }

  const list = (id: string | undefined) =>
    id === undefined ? Promise.resolve([]) : api.recording.list(id);

  async function loadRecordings(id: string) {
    try {
      const listed = await list(id);
      if (entryId.value !== id) return;

      const listedIds = new Set(listed.map((r) => r.id));

      // A clip uploaded during the load may be missing from its answer.
      const uploaded = recordings.value.filter((r) => !listedIds.has(r.id));
      recordings.value = byRecordingTime([...listed, ...uploaded]);
      loaded.value = true;
      loadError.value = null;
    } catch (e) {
      if (entryId.value === id) loadError.value = messageOf(e);
    }
  }

  const reload = createReload(recordings, () => list(entryId.value));

  /** The first load again, after it failed. */
  async function retryLoad() {
    if (entryId.value !== undefined) await loadRecordings(entryId.value);
  }

  function stopOwnTranscription() {
    if (ownAbort !== undefined && ownAbort === transcriptionAbort) {
      cancelTranscription();
    }
  }

  watch(
    lastUploaded,
    (uploaded) => {
      if (!uploaded || uploaded.entry_id !== entryId.value) return;

      // The entry's list may have loaded it already.
      const known = recordings.value.some((r) => r.id === uploaded.id);
      if (known) return;

      recordings.value = byRecordingTime([...recordings.value, uploaded]);
    },
    { flush: "sync" },
  );

  /**
   * A strip of the entry there is now: its journal body without a
   * `promptResponseId`, else that answer. Only for a screen with an entry.
   */
  function entryStrip(promptResponseId?: string): RecordingStrip {
    const id = entryId.value!;
    const rows = { entryId: id, answerId: promptResponseId };

    return {
      target: promptResponseId ?? `${id}/body`,
      place: { kind: "rows", ...rows },
      locate: () => Promise.resolve(rows),
    };
  }

  /** Uploads a new clip. Until that works it stays in `unsentRecordings`. */
  function uploadRecording(
    blob: Blob,
    mimeType: string,
    durationMs: number,
    strip: RecordingStrip,
  ) {
    error.value = null;

    const clip = {
      ...strip,
      id: crypto.randomUUID(),
      blob,
      mimeType,
      durationMs,
      recordedAt: new Date().toISOString(),
      error: null,
      resending: false,
      gone: false,
    };
    keepClip(clip);

    return sendRecording(clip);
  }

  async function playRecording(recording: Recording) {
    if (fetching.value !== null) return;

    fetching.value = recording.id;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);

    try {
      const blob = await api.recording.audio(recording.id, recording.mime_type);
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
      recordings.value = recordings.value.filter((r) => r.id !== id);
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
      recordings.value = [];
      loaded.value = false;
      loadError.value = null;
      error.value = null;
      stopPlaying();
      stopOwnTranscription();
      if (id !== undefined) loadRecordings(id);
    },
    { immediate: true },
  );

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
    entryStrip,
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
