<script setup lang="ts">
import { Choice } from "@journal/ui-common";
import {
  Lightbulb,
  MessageCircleQuestionMark,
  Mountain,
  Repeat,
  SquareCheck,
} from "lucide-vue-next";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import PhoneBucketList from "../components/PhoneBucketList.vue";
import PhoneHabitList from "../components/PhoneHabitList.vue";
import PhoneLessonList from "../components/PhoneLessonList.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneSetList from "../components/PhoneSetList.vue";
import PhoneTodoGroups from "../components/PhoneTodoGroups.vue";
import { useBucketList } from "../composables/useBucketList";
import { useHabits } from "../composables/useHabits";
import { useLessons } from "../composables/useLessons";
import { usePromptBank } from "../composables/usePromptBank";
import { useTasks } from "../composables/useTasks";

// The list shown lives in the URL (`?list=bucket`), none for todos.
const LISTS = [
  { value: undefined, label: "Todos", icon: SquareCheck },
  { value: "habits", label: "Habits", icon: Repeat },
  { value: "questions", label: "Questions", icon: MessageCircleQuestionMark },
  { value: "bucket", label: "Bucket", icon: Mountain },
  { value: "lessons", label: "Lessons", icon: Lightbulb },
];

const route = useRoute();
const router = useRouter();

const shown = computed(
  () => LISTS.find((list) => list.value === route.query.list)?.value,
);

// Each list loads itself: this only says when the shown one is in.
const todos = useTasks();
const habits = useHabits();
const bank = usePromptBank();
const bucket = useBucketList();
const lessons = useLessons();

const ready = computed(() => {
  switch (shown.value) {
    case "habits":
      return habits.loaded.value;
    case "questions":
      return bank.loaded.value;
    case "bucket":
      return bucket.loaded.value;
    case "lessons":
      return lessons.loaded.value;
    default:
      return todos.loaded.value;
  }
});

// Replaces: Back leaves the tab, not the switch, and goes where it would.
function show(list: string | undefined) {
  const from = route.query.from;
  router.replace({ name: "phone-lists", query: { list, from } });
}
</script>

<template>
  <PhoneScreen class="phone-lists" :ready="ready">
    <Choice
      :model-value="shown"
      :options="LISTS"
      label="List"
      class="tabs"
      @update:model-value="show"
    />
    <PhoneHabitList v-if="shown === 'habits'" />
    <PhoneSetList v-else-if="shown === 'questions'" />
    <PhoneBucketList v-else-if="shown === 'bucket'" />
    <PhoneLessonList v-else-if="shown === 'lessons'" />
    <PhoneTodoGroups v-else />
  </PhoneScreen>
</template>

<style scoped lang="scss">
.tabs {
  margin-bottom: 0.75rem;
}
</style>
