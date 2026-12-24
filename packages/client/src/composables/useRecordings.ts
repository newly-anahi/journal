import {
  inject,
  onScopeDispose,
  provide,
  ref,
  type InjectionKey,
  type Ref,
} from "vue";

import { api, type Recording } from "../api";
import { download } from "../download";
import { messageOf } from "../errors";
import { recordingFilename } from "../recordingFile";

type Playing = { id: string; url: string };

/** Identifies one target (the body, or a prompt) so a strip shows only its own status. */
export const targetKey = (promptResponseId: string | null | undefined) => {
  return promptResponseId ?? "body";
};

// One entry's recordings, body and prompts together. Revokes the playing clip's
// object URL when another clip replaces it or the owner unmounts.
// State is per entry, so not a singleton.
export function useRecordings(entryId: Ref<string>) {
  const recordings = ref<Recording[]>([]);
  const playing = ref<Playing | null>(null);
  const busy = ref(false);
  const error = ref<string | null>(null);
  // The target whose action produced `busy` / `error`.
  const actionKey = ref<string>(targetKey(undefined));

  // A second tap mustn't start a second save.
  let downloading = false;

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
      recordings.value = await api.recording.list(entryId.value);
    } catch (e) {
      fail(e);
    }
  }

  // promptResponseId undefined = a recording of the entry's journal body.
  async function uploadRecording(
    blob: Blob,
    mimeType: string,
    durationMs: number,
    promptResponseId?: string,
  ) {
    error.value = null;
    actionKey.value = targetKey(promptResponseId);
    busy.value = true;

    try {
      const created = await api.recording.upload(
        entryId.value,
        blob,
        mimeType,
        durationMs,
        promptResponseId,
      );
      recordings.value.push(created);
    } catch (e) {
      fail(e);
    } finally {
      busy.value = false;
    }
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

  async function removeRecording(recording: Recording) {
    const id = recording.id;
    error.value = null;
    actionKey.value = targetKey(recording.prompt_response_id);

    try {
      await api.recording.remove(id);
      if (playing.value?.id === id) stopPlaying();
      recordings.value = recordings.value.filter((r) => r.id !== id);
    } catch (e) {
      fail(e);
    }
  }

  loadRecordings();
  onScopeDispose(stopPlaying);

  return {
    recordings,
    playing,
    busy,
    error,
    actionKey,
    uploadRecording,
    playRecording,
    downloadRecording,
    removeRecording,
  };
}

export type EntryRecordings = ReturnType<typeof useRecordings>;

const recordingsKey: InjectionKey<EntryRecordings> = Symbol("entryRecordings");

// EntryDetail provides one entry's recordings; every VoiceNotes under it reads them.
export function provideRecordings(entryId: Ref<string>): void {
  provide(recordingsKey, useRecordings(entryId));
}

export function injectRecordings(): EntryRecordings {
  const recordings = inject(recordingsKey);
  if (!recordings) throw new Error("VoiceNotes needs EntryDetail's recordings");
  return recordings;
}
