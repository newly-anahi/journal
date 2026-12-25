<script setup lang="ts">
import { Alert, AudioRecorder } from "@journal/ui-common";
import { computed, onBeforeUnmount, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import { injectRecordings, targetKey } from "../composables/useRecordings";
import { inShell, keepScreenOn } from "../shell";
import RecordingItem from "./RecordingItem.vue";
import UnsentRecordingItem from "./UnsentRecordingItem.vue";

// A record button plus the recordings of one target: the entry's body (no promptResponseId) or one prompt's answer.
// `shown` turning false stops the recording.
const props = withDefaults(
  defineProps<{ promptResponseId?: string; shown?: boolean }>(),
  { promptResponseId: undefined, shown: true },
);

const {
  recordings,
  unsentRecordings,
  playing,
  error,
  actionKey,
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
} = injectRecordings();

// `error` is shared by every strip, so each shows it only when the last action
// was its own.
const isActionTarget = computed(
  () => actionKey.value === targetKey(props.promptResponseId),
);
const ownRecordings = computed(() =>
  recordings.value.filter(
    (r) => (r.prompt_response_id ?? undefined) === props.promptResponseId,
  ),
);

const strip = computed(() => entryStrip(props.promptResponseId));
const ownUnsent = computed(() =>
  unsentRecordings.value.filter((clip) => clip.target === strip.value.target),
);

function onRecorded(blob: Blob, mimeType: string, durationMs: number) {
  return uploadRecording(blob, mimeType, durationMs, strip.value);
}

const route = useRoute();
const recorder = useTemplateRef("recorder");

watch(
  () => props.shown,
  (shown) => {
    if (!shown) recorder.value?.stop();
  },
);

// Phone only: on a laptop, people change tabs while they talk.
function stopWhenHidden() {
  if (route.meta.phone === true && document.visibilityState === "hidden") {
    recorder.value?.stop();
  }
}

document.addEventListener("visibilitychange", stopWhenHidden);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", stopWhenHidden);
});
</script>

<template>
  <div class="voice-notes">
    <AudioRecorder
      ref="recorder"
      :save="onRecorded"
      :recording-changed="inShell ? keepScreenOn : undefined"
    />
    <Alert v-if="error !== null && isActionTarget">{{ error }}</Alert>
    <UnsentRecordingItem
      v-for="clip in ownUnsent"
      :key="clip.id"
      :clip="clip"
      @retry="sendRecording(clip)"
      @discard="discardUnsent(clip.id)"
    />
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
</style>
