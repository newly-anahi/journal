<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import HabitList from "../components/HabitList.vue";
import WeekReview from "../components/WeekReview.vue";
import { useToday } from "../composables/useToday";
import { reviewedWeek } from "../weekReview";

const route = useRoute();
const router = useRouter();
const today = useToday();

// The week lives in the URL, so back and reload keep it.
const week = computed({
  get: () => reviewedWeek(route.query.week, today.value, today.value),
  set: (next: string) => {
    router.push({ name: "phone-week", query: { week: next } });
  },
});

function openDay(date: string) {
  const query = { from: "week" };
  return router.push({ name: "phone-day", params: { date }, query });
}
</script>

<template>
  <div class="phone-week">
    <WeekReview v-model:week-start="week" shown-date="" @select="openDay" />
    <HabitList :date="today" />
  </div>
</template>

<style scoped lang="scss">
.phone-week {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  font-family: var(--font-sans);
}
</style>
