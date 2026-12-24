<script setup lang="ts">
import { Alert, TextArea } from "@journal/ui-common";
import { ref, watch } from "vue";

import { useDraft } from "../composables/useDraft";
import { answerDrafts } from "../composables/usePromptResponses";

// The answer box of one prompt response, autosaved. Starts from text an earlier
// box couldn't save, else from `response`, and never reads the saved text back.
const props = defineProps<{ id: string; response: string | null }>();

const { error, schedule, flush } = useDraft(answerDrafts, props.id);

const text = ref(answerDrafts.get(props.id) ?? props.response ?? "");
watch(text, schedule);
</script>

<template>
  <div class="prompt-answer">
    <TextArea
      v-model="text"
      placeholder="Your response..."
      class="answer-input"
      @blur="flush"
    />
    <Alert v-if="error !== null">{{ error }}</Alert>
  </div>
</template>

<style scoped lang="scss">
.prompt-answer {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.answer-input {
  min-height: 70px;
}
</style>
