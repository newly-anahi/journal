<script setup lang="ts">
import { AddRow, Icon, ListRow, PickDialog } from "@journal/ui-common";
import { Check } from "lucide-vue-next";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { injectRecordings } from "../composables/useRecordings";
import {
  questionDrafts,
  type DayQuestion,
  type DayQuestionSet,
} from "../dayQuestions";
import { paramFromSlideIndex } from "../questionPager";

// A row per set of the day, opening its questions, then one to pick another.
const props = defineProps<{
  date: string;
  sets: DayQuestionSet[];
  /** The sets the day doesn't show. */
  others: DayQuestionSet[];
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

// "" for a set nothing was answered in.
function statusOf(set: DayQuestionSet): string {
  if (set.questions.some(hasFailed)) return "Not saved";

  // Spoken answers are among what's missing: these would leave them out.
  const stored = set.questions.some((q) => q.response !== undefined);
  if (stored && loadError.value !== null) return "Voice notes didn't load";

  const total = set.questions.length;
  if (total === 0) return "No questions yet";

  const answered = set.questions.filter(isAnswered).length;
  if (answered === 0) return "";

  return answered < total ? "Started" : "Answered";
}

const rows = computed(() =>
  props.sets.map((set) => ({ set, status: statusOf(set) })),
);

const choosing = ref(false);

// With no set above it, there is none to be another of.
const chooseLabel = computed(() =>
  props.sets.length === 0 ? "Pick a set" : "Another set",
);
const choices = computed(() =>
  props.others.map((set) => ({
    id: set.id,
    label: set.name,
    ...(set.questions.length === 0 && { note: "No questions yet" }),
  })),
);

function pick(id: string) {
  choosing.value = false;

  const set = props.others.find((other) => other.id === id);
  if (set) open(set);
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
  <ListRow v-for="row in rows" :key="row.set.id" opens @open="open(row.set)">
    {{ row.set.name }}
    <template v-if="row.status !== ''" #note>
      <Icon
        v-if="row.status === 'Answered'"
        :icon="Check"
        :size="16"
        class="check"
      />
      {{ row.status }}
    </template>
  </ListRow>
  <template v-if="others.length > 0">
    <AddRow :label="chooseLabel" @add="choosing = true" />
  </template>
  <PickDialog
    v-if="choosing"
    :title="chooseLabel"
    :options="choices"
    @pick="pick"
    @close="choosing = false"
  />
</template>

<style scoped lang="scss">
.check {
  vertical-align: middle;
  color: var(--color-text-muted);
}
</style>
