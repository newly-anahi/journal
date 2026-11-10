<script setup lang="ts">
import { Clickable, Confirm, Icon, TextArea } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";

import VoiceNotes from "./VoiceNotes.vue";

// One row -- a prompt's text plus its (editable, blur-to-save) response.
// Owns no data, just emits intent -- PromptsPanel owns the actual mutations.
defineProps<{ id: string; promptText: string; response: string }>();

const emit = defineEmits<{
  updateResponse: [value: string];
  save: [];
  remove: [];
}>();
</script>

<template>
  <div class="response-item">
    <div class="response-item-header">
      <p class="prompt-text">{{ promptText }}</p>
      <Confirm
        title="Remove this prompt?"
        message="Your response will be deleted too."
        confirm-label="Remove"
        variant="danger"
      >
        <Clickable class="response-delete" @click="emit('remove')">
          <Icon :icon="Trash2" :size="14" />
        </Clickable>
      </Confirm>
    </div>
    <TextArea
      :model-value="response"
      placeholder="Your response..."
      class="response-input"
      @update:model-value="emit('updateResponse', $event)"
      @blur="emit('save')"
    />
    <VoiceNotes :prompt-response-id="id" />
  </div>
</template>

<style scoped lang="scss">
.response-item-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}
.prompt-text {
  font-family: var(--font-serif);
  font-size: 0.95rem;
  margin: 0;
  color: var(--color-text);
}
.response-delete {
  flex-shrink: 0;
  color: var(--color-text-muted);

  &:hover {
    color: var(--color-danger);
  }
}
.response-input {
  min-height: 70px;
}
</style>
