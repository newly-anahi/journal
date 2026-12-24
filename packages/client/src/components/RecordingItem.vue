<script setup lang="ts">
import { AudioPlayer, Confirm, Icon, IconButton } from "@journal/ui-common";
import { Download, Play, Trash2 } from "lucide-vue-next";
import { computed } from "vue";

import type { Recording } from "../api";
import { formatRecordingTime } from "../dates";

// When it was recorded, how long, a player once loaded. Emits intent, owns no data.
const props = defineProps<{
  recording: Recording;
  playingUrl?: string;
}>();

const emit = defineEmits<{ play: []; download: []; remove: [] }>();

const label = computed(() => {
  const when = formatRecordingTime(props.recording.created_at);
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
        <IconButton
          v-if="playingUrl === undefined"
          aria-label="Play"
          @click="emit('play')"
        >
          <Icon :icon="Play" :size="14" />
        </IconButton>
        <IconButton aria-label="Download" @click="emit('download')">
          <Icon :icon="Download" :size="14" />
        </IconButton>
        <Confirm
          title="Delete this recording?"
          message="The audio will be deleted for good."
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
    <AudioPlayer v-if="playingUrl !== undefined" :src="playingUrl" autoplay />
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
.recording-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
