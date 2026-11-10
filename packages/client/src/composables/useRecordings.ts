import {
  inject,
  onScopeDispose,
  provide,
  ref,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

import { api, type Recording } from "../api";

type Playing = { id: string; url: string };

/** Identifies one target (the body, or a prompt) so a strip shows only its own status. */
export const targetKey = (promptResponseId: string | null | undefined) => {
  return promptResponseId ?? "body";
};

// One entry's recordings, body and prompts together: one list call per entry,
// and each VoiceNotes strip filters its own. Unlike useEntries it is not a
// singleton: its state is per entry. Owns the object URL of the clip being
// played, so it is revoked when another clip replaces it, the entry changes,
// or the owning component unmounts.
export function useRecordings(entryId: Ref<string>) {
  const recordings = ref<Recording[]>([]);
  const playing = ref<Playing | null>(null);
  const busy = ref(false);
  const error = ref<string | null>(null);
  // The target whose action produced `busy` / `error`.
  const actionKey = ref<string>(targetKey(undefined));

  function stopPlaying() {
    if (playing.value) URL.revokeObjectURL(playing.value.url);
    playing.value = null;
  }

  function fail(e: unknown) {
    error.value = e instanceof Error ? e.message : String(e);
  }

  async function load() {
    const forEntry = entryId.value;
    error.value = null;
    stopPlaying();
    recordings.value = [];

    try {
      const rows = await api.recording.list(forEntry);
      // The user moved to another entry while this was loading.
      if (entryId.value === forEntry) recordings.value = rows;
    } catch (e) {
      fail(e);
    }
  }

  // promptResponseId undefined = a recording of the entry's journal body.
  async function upload(
    blob: Blob,
    mimeType: string,
    durationMs: number,
    promptResponseId?: string,
  ) {
    const forEntry = entryId.value;
    error.value = null;
    actionKey.value = targetKey(promptResponseId);
    busy.value = true;

    try {
      const created = await api.recording.upload(
        forEntry,
        blob,
        mimeType,
        durationMs,
        promptResponseId,
      );
      if (entryId.value === forEntry) recordings.value.push(created);
    } catch (e) {
      fail(e);
    } finally {
      busy.value = false;
    }
  }

  async function play(recording: Recording) {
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

  async function remove(recording: Recording) {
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

  watch(entryId, load, { immediate: true });
  onScopeDispose(stopPlaying);

  return { recordings, playing, busy, error, actionKey, upload, play, remove };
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
