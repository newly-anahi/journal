<script setup lang="ts">
import { Alert, AudioRecorder } from "@journal/ui-common";
import { computed } from "vue";

import { injectRecordings, targetKey } from "../composables/useRecordings";
import RecordingItem from "./RecordingItem.vue";

// A record button plus the recordings of one target: the entry's journal body
// (no promptResponseId) or one prompt's answer. The entry's recordings load
// once in EntryDetail, so this only filters them.
const props = defineProps<{ promptResponseId?: string }>();

const { recordings, playing, busy, error, actionKey, upload, play, remove } =
  injectRecordings();

// `busy` and `error` are shared by every strip, so each shows them only when
// the last action was its own.
const isActionTarget = computed(
  () => actionKey.value === targetKey(props.promptResponseId),
);
const mine = computed(() =>
  recordings.value.filter(
    (r) => (r.prompt_response_id ?? undefined) === props.promptResponseId,
  ),
);

function onRecorded(blob: Blob, mimeType: string, durationMs: number) {
  return upload(blob, mimeType, durationMs, props.promptResponseId);
}
</script>

<template>
  <div class="voice-notes">
    <AudioRecorder :disabled="busy" @recorded="onRecorded" />
    <p v-if="busy && isActionTarget" class="status">
      Encrypting and uploading...
    </p>
    <Alert v-if="error && isActionTarget">{{ error }}</Alert>
    <RecordingItem
      v-for="recording in mine"
      :key="recording.id"
      :recording="recording"
      :playing-url="playing?.id === recording.id ? playing?.url : undefined"
      @play="play(recording)"
      @remove="remove(recording)"
    />
  </div>
</template>

<style scoped lang="scss">
.voice-notes {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
.status {
  margin: 0;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
