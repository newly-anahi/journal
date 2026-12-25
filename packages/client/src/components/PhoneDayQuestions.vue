<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { injectRecordings } from "../composables/useRecordings";
import {
  questionDrafts,
  type DayQuestion,
  type DayQuestionSet,
} from "../dayQuestions";
import { paramFromSlideIndex } from "../questionPager";
import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneOtherSetsDialog from "./PhoneOtherSetsDialog.vue";

// A row per set of the day, opening its questions, then "Another set".
const props = defineProps<{
  date: string;
  sets: DayQuestionSet[];
  /** The sets the day doesn't show. */
  others: DayQuestionSet[];
  /** No set has a weekday picked. */
  dayless: boolean;
}>();

const route = useRoute();
const router = useRouter();
const { recordings, unsentRecordings, loadError } = injectRecordings();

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

  // Spoken answers are among what's missing: a count would leave them out.
  const stored = set.questions.some((q) => q.response !== undefined);
  if (stored && loadError.value !== null) return "Voice notes didn't load";

  const answered = set.questions.filter(isAnswered).length;
  if (answered > 0) return `${answered} answered`;

  const total = set.questions.length;
  if (total === 0) return "No questions yet";

  return total === 1 ? "1 question" : `${total} questions`;
}

const rows = computed(() =>
  props.sets.map((set) => ({ set, status: statusOf(set) })),
);

const choosing = ref(false);

function pick(set: DayQuestionSet) {
  choosing.value = false;
  open(set);
}

// At the first that failed, else the first still unanswered.
function open(set: DayQuestionSet) {
  // Nothing to answer: its page is where questions are added.
  if (set.questions.length === 0) {
    router.push({ name: "phone-set", params: { id: set.id } });
    return;
  }

  const failed = set.questions.findIndex(hasFailed);
  const unanswered = set.questions.findIndex((q) => !isAnswered(q));
  const first = failed === -1 ? unanswered : failed;
  const index = paramFromSlideIndex(Math.max(first, 0));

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
  <template v-if="others.length > 0">
    <RouterLink
      v-if="dayless"
      :to="{ name: 'phone-lists', query: { list: 'questions' } }"
      class="pick-days"
      replace
    >
      Pick days for your sets
    </RouterLink>
    <PhoneAddRow label="Another set" @add="choosing = true" />
  </template>
  <PhoneOtherSetsDialog
    v-if="choosing"
    :sets="others"
    @pick="pick"
    @close="choosing = false"
  />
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
  @include p.chevron;
}
.pick-days {
  @include p.link;
}
</style>
