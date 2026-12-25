<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { injectRecordings } from "../composables/useRecordings";
import {
  questionDrafts,
  type DayQuestion,
  type DayQuestionSet,
} from "../dayQuestions";
import { paramFromSlideIndex } from "../questionPager";

// A row per set of the day, opening its questions.
const props = defineProps<{ date: string; sets: DayQuestionSet[] }>();

const route = useRoute();
const router = useRouter();
const { recordings, unsentRecordings } = injectRecordings();

// Text or a clip counts, saved or not.
function isAnswered(question: DayQuestion): boolean {
  const { key, response } = question;
  const text = questionDrafts.get(key) ?? response?.response ?? "";
  if (text.trim() !== "") return true;

  const hasSaved = recordings.value.some(
    (r) =>
      r.prompt_response_id !== null && r.prompt_response_id === response?.id,
  );
  return hasSaved || unsentRecordings.value.some((c) => c.target === key);
}

function hasFailed(question: DayQuestion): boolean {
  if (questionDrafts.errorOf(question.key) !== null) return true;

  return unsentRecordings.value.some(
    (clip) => clip.target === question.key && clip.error !== null,
  );
}

function statusOf(set: DayQuestionSet): string {
  if (set.questions.some(hasFailed)) return "Not saved";

  const answered = set.questions.filter(isAnswered).length;
  if (answered > 0) return `${answered} answered`;

  const total = set.questions.length;
  return total === 1 ? "1 question" : `${total} questions`;
}

const rows = computed(() =>
  props.sets.map((set) => ({ set, status: statusOf(set) })),
);

// At the first question still unanswered.
function open(set: DayQuestionSet) {
  const unanswered = set.questions.findIndex((q) => !isAnswered(q));
  const index = paramFromSlideIndex(Math.max(unanswered, 0));

  router.push({
    name: "phone-question",
    params: { date: props.date, set: set.id, index },
    query: route.query,
  });
}
</script>

<template>
  <button
    v-for="row in rows"
    :key="row.set.id"
    type="button"
    class="phone-day-questions"
    @click="open(row.set)"
  >
    <span class="name">{{ row.set.name }}</span>
    <small class="status">{{ row.status }}</small>
    <span class="chevron" aria-hidden="true">&#8250;</span>
  </button>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-day-questions {
  @include p.bare;
  @include p.row;
  border-bottom: 1px solid var(--color-border-soft);

  &:last-child {
    border-bottom: none;
  }
}
.name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.status {
  @include p.note;
}
.chevron {
  color: var(--color-accent-strong);
  font-size: 1.25rem;
}
</style>
