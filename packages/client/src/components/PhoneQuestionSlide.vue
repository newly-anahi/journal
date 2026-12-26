<script setup lang="ts">
import { GrowingText, Section } from "@journal/ui-common";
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
const props = defineProps<{
  setName: string;
  question: DayQuestion;
  shown: boolean;
}>();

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

function onInput(typed: string) {
  typeAnswer(props.question.key, typed, props.question.response?.response);
}
</script>

<template>
  <div class="phone-question-slide">
    <p class="set">{{ setName }}</p>
    <h2 class="question">{{ question.text }}</h2>
    <Section>
      <div>
        <GrowingText
          ref="box"
          plain
          serif
          class="page"
          :model-value="text"
          :aria-label="question.text"
          placeholder="Type or record"
          @update:model-value="onInput"
          @blur="flush"
        />
        <PhoneSaveStatus
          class="status"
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
    </Section>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.set {
  @include p.note;
  margin: 0;
  padding: 0.5rem 0.25rem 0;
  overflow-wrap: anywhere;
}
.question {
  margin: 0;
  padding: 0.25rem 0.25rem 1rem;
  font-family: var(--font-serif);
  font-size: 1.4375rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.phone-question-slide textarea.page {
  min-height: 8rem;
  border-bottom: 1px solid var(--color-border-soft);
}
.status {
  min-height: 1.75rem;
}
</style>
