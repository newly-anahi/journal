<script setup lang="ts">
import {
  Alert,
  AudioRecorder,
  Confirm,
  Icon,
  IconButton,
  ListRow,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed, onBeforeUnmount, useTemplateRef, watch } from "vue";

import { useArrived } from "../composables/usePage";
import { injectRecordings, targetKey } from "../composables/useRecordings";
import type { Destination } from "../composables/useUploads";
import { formatClipLength } from "../dates";
import { inShell, keepScreenOn } from "../shell";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneRecordingRow from "./PhoneRecordingRow.vue";
import RetryButton from "./RetryButton.vue";

// One strip's clips as rows, the slot, then Record with `beside` next to it.
// `responseId` picks the saved clips: null the diary's, undefined none yet.
// `shown` turning false stops recording, and so does leaving the page.
const props = defineProps<{
  strip: Destination;
  responseId: string | null | undefined;
  shown: boolean;
}>();

const {
  recordings,
  unsentRecordings,
  playing,
  loadError,
  retryLoad,
  fetching,
  error,
  actionKey,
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

const saved = computed(() =>
  recordings.value.filter((r) => r.prompt_response_id === props.responseId),
);
const unsent = computed(() =>
  unsentRecordings.value.filter((clip) => clip.target === props.strip.target),
);
// `error` is shared by every strip: each shows it after its own action.
const isActionTarget = computed(
  () =>
    props.responseId !== undefined &&
    actionKey.value === targetKey(props.responseId),
);

function onRecorded(blob: Blob, mimeType: string, durationMs: number) {
  return uploadRecording(blob, mimeType, durationMs, props.strip);
}

const recorder = useTemplateRef("recorder");

const arrived = useArrived();
watch(
  () => props.shown && arrived.value,
  (shown) => {
    if (!shown) recorder.value?.stop();
  },
);

function stopWhenHidden() {
  if (document.visibilityState === "hidden") recorder.value?.stop();
}

document.addEventListener("visibilitychange", stopWhenHidden);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", stopWhenHidden);
});
</script>

<template>
  <div class="phone-voice-notes">
    <PhoneLoadFailure
      v-if="loadError !== null"
      :message="`Voice notes didn't load: ${loadError}`"
      :retry="retryLoad"
    />
    <PhoneRecordingRow
      v-for="recording in saved"
      :key="recording.id"
      :recording="recording"
      :playing-url="playing?.id === recording.id ? playing?.url : undefined"
      :transcription="
        transcription?.recordingId === recording.id ? transcription : undefined
      "
      :transcribe-disabled="transcription !== null"
      :loading="fetching === recording.id"
      @play="playRecording(recording)"
      @download="downloadRecording(recording)"
      @remove="removeRecording(recording)"
      @transcribe="transcribeRecording(recording)"
      @cancel="cancelTranscription()"
      @remove-text="removeTranscript(recording)"
    />
    <ListRow v-for="clip in unsent" :key="clip.id">
      <span class="length">{{ formatClipLength(clip.durationMs) }}</span>
      <template #below>
        <span>{{ clip.error === null ? "Saving..." : "Not saved." }}</span>
      </template>
      <template v-if="clip.error !== null" #end>
        <RetryButton @click="sendRecording(clip)" />
        <Confirm
          :title="`Delete the ${formatClipLength(clip.durationMs)} voice note?`"
          message="It was never saved, so the audio will be gone for good."
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            aria-label="Delete"
            @click="discardUnsent(clip.id)"
          >
            <Icon :icon="Trash2" :size="18" />
          </IconButton>
        </Confirm>
      </template>
    </ListRow>
    <Alert v-if="error !== null && isActionTarget">{{ error }}</Alert>
    <slot />
    <div class="actions">
      <AudioRecorder
        ref="recorder"
        class="record"
        :save="onRecorded"
        :recording-changed="inShell ? keepScreenOn : undefined"
      />
      <slot name="beside" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.phone-voice-notes > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.length {
  font-variant-numeric: tabular-nums;
}
// Equal halves, `beside` too.
.actions {
  display: flex;
  align-items: center;

  > :deep(*) {
    flex: 1;
    min-width: 0;
  }
}
.record {
  justify-content: center;
  min-height: 48px;

  :deep(.audio-recorder-controls) {
    justify-content: center;
  }

  // Stop keeps its red edge.
  :deep(.button.default) {
    border-color: transparent;
    color: var(--color-accent-strong);
  }
}
</style>
