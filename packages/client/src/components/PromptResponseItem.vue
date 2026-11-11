<script setup lang="ts">
import { Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { useTemplateRef } from "vue";

import PromptAnswer from "./PromptAnswer.vue";
import VoiceNotes from "./VoiceNotes.vue";

// A prompt's text plus its response and recordings, with a delete control
// (laptop only). `save` is the owner's action; emits intent, owns no other data.
defineProps<{
  id: string;
  promptText: string;
  response: string | null;
  save: (text: string) => Promise<boolean>;
}>();

const emit = defineEmits<{ remove: [] }>();

const answer = useTemplateRef("answer");

// A pending save would target a response that is about to be deleted.
function remove() {
  answer.value?.cancel();
  emit("remove");
}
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
        <IconButton variant="danger" aria-label="Remove prompt" @click="remove">
          <Icon :icon="Trash2" :size="14" />
        </IconButton>
      </Confirm>
    </div>
    <PromptAnswer ref="answer" :response="response" :save="save" />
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
</style>
