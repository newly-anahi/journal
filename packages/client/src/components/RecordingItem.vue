<script setup lang="ts">
import {
  AudioPlayer,
  Clickable,
  Confirm,
  Icon,
  IconButton,
} from "@journal/ui-common";
import { Play, Trash2 } from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed } from "vue";

import type { Recording } from "../api";

// One row -- when it was recorded, how long, and a player once loaded.
// Owns no data, just emits intent -- useRecordings owns the mutations.
const props = defineProps<{
  recording: Recording;
  playingUrl?: string;
}>();

const emit = defineEmits<{ play: []; remove: [] }>();

const label = computed(() => {
  const when = DateTime.fromISO(props.recording.created_at).toFormat(
    "MMM d, h:mm a",
  );
  const totalSeconds = Math.round(props.recording.duration_ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${when} · ${minutes}:${seconds}`;
});
</script>

<template>
  <div class="recording-item">
    <div class="recording-item-header">
      <p class="recording-label">{{ label }}</p>
      <div class="recording-actions">
        <IconButton v-if="!playingUrl" aria-label="Play" @click="emit('play')">
          <Icon :icon="Play" :size="14" />
        </IconButton>
        <Confirm
          title="Delete this recording?"
          message="The audio will be deleted for good."
          confirm-label="Delete"
          variant="danger"
        >
          <Clickable
            class="recording-delete"
            aria-label="Delete"
            @click="emit('remove')"
          >
            <Icon :icon="Trash2" :size="14" />
          </Clickable>
        </Confirm>
      </div>
    </div>
    <AudioPlayer v-if="playingUrl" :src="playingUrl" autoplay />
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
.recording-delete {
  color: var(--color-text-muted);

  &:hover {
    color: var(--color-danger);
  }
}
.recording-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
