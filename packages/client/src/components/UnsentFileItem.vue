<script setup lang="ts">
import { Alert, Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed } from "vue";

import type { Unsent } from "../composables/useUploads";
import {
  formatClipLength,
  formatPhotoLabel,
  formatRecordingLabel,
} from "../dates";
import RetryButton from "./RetryButton.vue";

// A voice note or photo the server doesn't have yet: what it is, and that it's
// saving, or why it failed and a retry. Emits intent, owns no data.
const props = defineProps<{ item: Unsent }>();

const emit = defineEmits<{ retry: []; discard: [] }>();

const label = computed(() =>
  props.item.kind === "voice"
    ? formatRecordingLabel(props.item.recordedAt, props.item.durationMs)
    : formatPhotoLabel(props.item.pickedAt),
);

const question = computed(() => {
  if (props.item.kind === "photo") {
    return {
      title: "Delete the photo?",
      message: "It was never saved here. It stays in the phone's gallery.",
    };
  }

  const length = formatClipLength(props.item.durationMs);
  return {
    title: `Delete the ${length} voice note?`,
    message: "It was never saved, so the audio will be gone for good.",
  };
});
</script>

<template>
  <div class="unsent-file-item">
    <div class="unsent-file-item-header">
      <p class="file-label">{{ label }}</p>
      <p v-if="item.error === null" class="status">Saving...</p>
      <div v-else class="file-actions">
        <RetryButton @click="emit('retry')" />
        <Confirm
          :title="question.title"
          :message="question.message"
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            aria-label="Delete"
            @click="emit('discard')"
          >
            <Icon :icon="Trash2" :size="14" />
          </IconButton>
        </Confirm>
      </div>
    </div>
    <Alert v-if="item.error !== null">Not saved: {{ item.error }}</Alert>
  </div>
</template>

<style scoped lang="scss">
.unsent-file-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.unsent-file-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.file-label {
  font-family: var(--font-sans);
  font-size: 0.875rem;
  margin: 0;
  color: var(--color-text);
}
.status {
  margin: 0;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.file-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
