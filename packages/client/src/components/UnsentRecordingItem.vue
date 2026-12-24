<script setup lang="ts">
import { Alert, Button, Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed } from "vue";

import type { UnsentRecording } from "../composables/useRecordings";
import { formatRecordingLabel } from "../dates";

// A recording whose upload failed: when, how long, why, and a retry. Emits
// intent, owns no data.
const props = defineProps<{ clip: UnsentRecording }>();

const emit = defineEmits<{ retry: []; discard: [] }>();

const label = computed(() =>
  formatRecordingLabel(props.clip.recordedAt, props.clip.durationMs),
);
</script>

<template>
  <div class="unsent-recording-item">
    <div class="unsent-recording-item-header">
      <p class="recording-label">{{ label }}</p>
      <div class="recording-actions">
        <Button @click="emit('retry')">Try again</Button>
        <Confirm
          title="Delete this recording?"
          message="It was never saved, so the audio will be gone for good."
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
    <Alert>Not saved: {{ clip.error }}</Alert>
  </div>
</template>

<style scoped lang="scss">
.unsent-recording-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.unsent-recording-item-header {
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
</style>
