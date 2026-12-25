<script setup lang="ts">
import {
  AudioPlayer,
  Button,
  Confirm,
  Icon,
  IconButton,
} from "@journal/ui-common";
import { Captions, CaptionsOff, Download, Play, Trash2 } from "lucide-vue-next";
import { computed } from "vue";

import type { Recording } from "../api";
import type { Transcription } from "../composables/useRecordings";
import { formatRecordingLabel } from "../dates";

// When it was recorded, how long, a player once loaded, its text. Emits intent, owns no data.
const props = defineProps<{
  recording: Recording;
  playingUrl?: string;
  /** Set while this recording is being transcribed. */
  transcription?: Transcription;
  /** True while any recording is being transcribed. */
  transcribeDisabled?: boolean;
  /** Its audio is being fetched, to play or download. */
  loading?: boolean;
}>();

const emit = defineEmits<{
  play: [];
  download: [];
  remove: [];
  transcribe: [];
  cancel: [];
  removeText: [];
}>();

const status = computed(() => {
  const percent = props.transcription?.percent ?? null;

  return percent === null
    ? "Transcribing…"
    : `Getting the speech model, ${percent}% (first time only)`;
});

const label = computed(() =>
  formatRecordingLabel(props.recording.created_at, props.recording.duration_ms),
);
</script>

<template>
  <div class="recording-item">
    <div class="recording-item-header">
      <p class="recording-label">{{ label }}</p>
      <div class="recording-actions">
        <IconButton
          v-if="playingUrl === undefined"
          aria-label="Play"
          @click="emit('play')"
        >
          <Icon :icon="Play" :size="14" />
        </IconButton>
        <IconButton
          v-if="recording.transcript === null"
          aria-label="Transcribe"
          title="Transcribe"
          :disabled="transcribeDisabled"
          @click="emit('transcribe')"
        >
          <Icon :icon="Captions" :size="14" />
        </IconButton>
        <IconButton
          v-else
          aria-label="Remove text"
          title="Remove text"
          @click="emit('removeText')"
        >
          <Icon :icon="CaptionsOff" :size="14" />
        </IconButton>
        <IconButton aria-label="Download" @click="emit('download')">
          <Icon :icon="Download" :size="14" />
        </IconButton>
        <Confirm
          title="Delete this recording?"
          :message="
            recording.transcript === null
              ? 'The audio will be deleted for good.'
              : 'The audio and its text will be deleted for good.'
          "
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            aria-label="Delete"
            @click="emit('remove')"
          >
            <Icon :icon="Trash2" :size="14" />
          </IconButton>
        </Confirm>
      </div>
    </div>
    <p v-if="loading" class="transcribing-status" role="status">Loading...</p>
    <AudioPlayer v-if="playingUrl !== undefined" :src="playingUrl" autoplay />
    <div v-if="transcription !== undefined" class="transcribing">
      <p class="transcribing-status" role="status">{{ status }}</p>
      <Button @click="emit('cancel')">Cancel</Button>
    </div>
    <p v-if="recording.transcript !== null" class="transcript">
      {{ recording.transcript }}
    </p>
  </div>
</template>

<style scoped lang="scss">
.recording-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.recording-label {
  font-family: var(--font-sans);
  font-size: 0.875rem;
  margin: 0;
  color: var(--color-text);
}
.recording-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.transcribing {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.transcribing-status {
  margin: 0;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.transcript {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
  color: var(--color-text);
}
.recording-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
