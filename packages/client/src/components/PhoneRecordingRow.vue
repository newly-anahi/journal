<script setup lang="ts">
import { AudioPlayer, Button, Confirm, Modal } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Recording } from "../api";
import type { Transcription } from "../composables/useRecordings";
import { formatClipLength } from "../dates";

// One saved clip as a row. Emits intent, owns no data.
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

const length = computed(() => formatClipLength(props.recording.duration_ms));

const status = computed(() => {
  const percent = props.transcription?.percent ?? null;

  const doing =
    percent === null
      ? "Transcribing…"
      : `Getting the speech model, ${percent}% (first time only)`;
  // Leaving the day cancels the run.
  return `${doing}. Stay on this day`;
});

const more = ref(false);

function download() {
  more.value = false;
  emit("download");
}

function removeText() {
  more.value = false;
  emit("removeText");
}

function remove() {
  more.value = false;
  emit("remove");
}
</script>

<template>
  <div class="phone-recording-row">
    <div class="line">
      <button
        type="button"
        class="play"
        :aria-label="`Play the ${length} voice note`"
        @click="emit('play')"
      >
        <span aria-hidden="true">&#9654;</span>
        <span class="length">{{ length }}</span>
      </button>
      <button
        v-if="recording.transcript === null"
        type="button"
        class="link"
        :disabled="transcribeDisabled"
        @click="emit('transcribe')"
      >
        Turn into text
      </button>
      <button
        type="button"
        class="link"
        :aria-label="`More for the ${length} voice note`"
        @click="more = true"
      >
        More
      </button>
    </div>
    <span v-if="loading" class="status" role="status">Loading...</span>
    <AudioPlayer v-if="playingUrl !== undefined" :src="playingUrl" autoplay />
    <div v-if="transcription !== undefined" class="line">
      <span class="status" role="status">{{ status }}</span>
      <button type="button" class="link" @click="emit('cancel')">Cancel</button>
    </div>
    <p v-if="recording.transcript !== null" class="transcript">
      {{ recording.transcript }}
    </p>
    <Modal v-model="more">
      <div class="phone-recording-actions">
        <Button @click="download">Download</Button>
        <Button v-if="recording.transcript !== null" @click="removeText">
          Remove text
        </Button>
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
          <Button variant="danger" @click="remove">Delete</Button>
        </Confirm>
        <Button @click="more = false">Done</Button>
      </div>
    </Modal>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.line {
  @include p.row;
}
.play {
  @include p.bare;
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 48px;
}
.length {
  font-variant-numeric: tabular-nums;
}
.link {
  @include p.link;

  &:disabled {
    color: var(--color-text-muted);
  }
}
.status {
  @include p.note;
  flex: 1;
}
.transcript {
  margin: 0;
  padding-bottom: 0.5rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}
.phone-recording-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  .button {
    justify-content: center;
    width: 100%;
    min-height: r.$touch-target;
  }
}
</style>
