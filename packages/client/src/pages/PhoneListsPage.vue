<script setup lang="ts">
import { Chip } from "@journal/ui-common";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import PhoneBucketList from "../components/PhoneBucketList.vue";
import PhoneHabitList from "../components/PhoneHabitList.vue";
import PhoneLessonList from "../components/PhoneLessonList.vue";
import PhoneSetList from "../components/PhoneSetList.vue";
import PhoneTodoGroups from "../components/PhoneTodoGroups.vue";

// The list shown lives in the URL (`?list=bucket`), none for todos.
const LISTS = [
  { query: undefined, label: "Todos" },
  { query: "habits", label: "Habits" },
  { query: "questions", label: "Questions" },
  { query: "bucket", label: "Bucket list" },
  { query: "lessons", label: "Lessons" },
];

const route = useRoute();
const router = useRouter();

const shown = computed(
  () => LISTS.find((list) => list.query === route.query.list)?.query,
);

// Replaces: Back leaves the tab, not the switch.
function show(list: string | undefined) {
  router.replace({ name: "phone-lists", query: { list } });
}
</script>

<template>
  <div class="phone-lists">
    <div class="switch" role="group" aria-label="List">
      <Chip
        v-for="list in LISTS"
        :key="list.label"
        :active="shown === list.query"
        :aria-pressed="shown === list.query"
        @click="show(list.query)"
      >
        {{ list.label }}
      </Chip>
    </div>
    <PhoneHabitList v-if="shown === 'habits'" />
    <PhoneSetList v-else-if="shown === 'questions'" />
    <PhoneBucketList v-else-if="shown === 'bucket'" />
    <PhoneLessonList v-else-if="shown === 'lessons'" />
    <PhoneTodoGroups v-else />
  </div>
</template>

<style scoped lang="scss">
.phone-lists {
  padding: 0.5rem 0.75rem 1.5rem;
  line-height: 1.4;
}
.switch {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
</style>
