<script setup lang="ts">
import { Alert, TextArea } from "@journal/ui-common";
import { ref, watch } from "vue";

import { useDraft } from "../composables/useDraft";
import { answerDrafts } from "../composables/usePromptResponses";

// The answer box of one prompt response, autosaved. Starts from text an earlier
// box couldn't save, else from `response`, and follows it while none is unsaved.
const props = defineProps<{ id: string; response: string | null }>();

const { error, schedule, flush } = useDraft(answerDrafts, props.id);

const text = ref(answerDrafts.get(props.id) ?? props.response ?? "");

watch(
  () => props.response,
  (saved) => {
    if (answerDrafts.get(props.id) === undefined) text.value = saved ?? "";
  },
);

watch(text, (typed) => {
  // Text that came from `response` isn't a draft.
  const isSaved =
    answerDrafts.get(props.id) === undefined &&
    typed === (props.response ?? "");
  if (!isSaved) schedule(typed);
});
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
