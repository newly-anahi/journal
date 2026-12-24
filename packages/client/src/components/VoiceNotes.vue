<script setup lang="ts">
import { Alert, AudioRecorder } from "@journal/ui-common";
import { computed } from "vue";

import { injectRecordings, targetKey } from "../composables/useRecordings";
import RecordingItem from "./RecordingItem.vue";

// A record button plus the recordings of one target: the entry's body (no promptResponseId) or one prompt's answer.
const props = defineProps<{ promptResponseId?: string }>();

const {
  recordings,
  playing,
  busy,
  error,
  actionKey,
  uploadRecording,
  playRecording,
  downloadRecording,
  removeRecording,
  transcription,
  transcribeRecording,
  cancelTranscription,
  removeTranscript,
} = injectRecordings();

// `busy` and `error` are shared by every strip, so each shows them only when
// the last action was its own.
const isActionTarget = computed(
  () => actionKey.value === targetKey(props.promptResponseId),
);
const ownRecordings = computed(() =>
  recordings.value.filter(
    (r) => (r.prompt_response_id ?? undefined) === props.promptResponseId,
  ),
);

function onRecorded(blob: Blob, mimeType: string, durationMs: number) {
  return uploadRecording(blob, mimeType, durationMs, props.promptResponseId);
}
</script>

<template>
  <div class="voice-notes">
    <AudioRecorder :disabled="busy" @recorded="onRecorded" />
    <p v-if="busy && isActionTarget" class="status">
      Encrypting and uploading...
    </p>
    <Alert v-if="error !== null && isActionTarget">{{ error }}</Alert>
    <RecordingItem
      v-for="recording in ownRecordings"
      :key="recording.id"
      :recording="recording"
      :playing-url="playing?.id === recording.id ? playing?.url : undefined"
      :transcription="
        transcription?.recordingId === recording.id ? transcription : undefined
      "
      :transcribe-disabled="transcription !== null"
      @play="playRecording(recording)"
      @download="downloadRecording(recording)"
      @remove="removeRecording(recording)"
      @transcribe="transcribeRecording(recording)"
      @cancel="cancelTranscription()"
      @remove-text="removeTranscript(recording)"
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
