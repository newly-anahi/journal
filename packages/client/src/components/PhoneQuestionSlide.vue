<script setup lang="ts">
import { computed, useTemplateRef, watch } from "vue";

import { useDraft } from "../composables/useDraft";
import {
  questionDrafts,
  questionStrip,
  typeAnswer,
  type DayQuestion,
} from "../dayQuestions";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";
import PhoneVoiceNotes from "./PhoneVoiceNotes.vue";

// One question, its answer box and clips. Keyed by question key by the parent.
const props = defineProps<{ question: DayQuestion; shown: boolean }>();

const { error, flush } = useDraft(questionDrafts, props.question.key);
const strip = questionStrip(props.question.key);

const box = useTemplateRef("box");
// Else the keyboard would go on typing into this one after a swipe.
watch(
  () => props.shown,
  (shown) => {
    if (!shown) box.value?.blur();
  },
);

const text = computed(
  () =>
    questionDrafts.get(props.question.key) ??
    props.question.response?.response ??
    "",
);

function onInput(event: Event) {
  const typed = (event.target as HTMLTextAreaElement).value;
  typeAnswer(props.question.key, typed, props.question.response?.response);
}
</script>

<template>
  <div class="phone-question-slide">
    <h2 class="question">{{ question.text }}</h2>
    <div class="card">
      <textarea
        ref="box"
        class="page"
        :value="text"
        :aria-label="question.text"
        placeholder="Type or record"
        @input="onInput"
        @blur="flush"
      />
      <PhoneSaveStatus
        :pending="questionDrafts.get(question.key) !== undefined"
        :failed="error !== null"
        :stored="question.response !== undefined"
        @retry="flush"
      />
      <PhoneVoiceNotes
        :strip="strip"
        :response-id="question.response?.id"
        :shown="shown"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.question {
  margin: 0;
  padding: 0.5rem 0.25rem 1rem;
  font-family: var(--font-serif);
  font-size: 1.4375rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.card {
  @include p.card;
}
.page {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 8rem;
  padding: 0.75rem 0;
  border: none;
  border-bottom: 1px solid var(--color-border-soft);
  background: none;
  color: var(--color-text);
  font-family: var(--font-serif);
  font-size: 1.0625rem;
  line-height: 1.5;
  resize: none;
  field-sizing: content;
}
</style>
