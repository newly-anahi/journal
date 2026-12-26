<script setup lang="ts">
import { computed } from "vue";

import type { Habit } from "../api";
import { formatShortWeekday } from "../dates";
import { isWeekMet, weekOf, type SlotState } from "../habitWeek";
import HabitSlot from "./HabitSlot.vue";

// The week `date` falls in as seven shapes, Sunday first.
const props = defineProps<{ habit: Habit; date: string }>();

const met = computed(() => isWeekMet(props.habit, props.date));
const days = computed(() =>
  weekOf(props.date).map((date) => {
    const done = props.habit.done_dates.includes(date);
    const filled: SlotState = met.value ? "met" : "partial";

    return { date, done, state: done ? filled : ("empty" as const) };
  }),
);

// "done Mon, Wed, goal met".
const readOut = computed(() => {
  const done = days.value.filter((day) => day.done);
  const names = done.map((day) => formatShortWeekday(day.date)).join(", ");
  const said = done.length === 0 ? "not done" : `done ${names}`;

  return met.value ? `${said}, goal met` : said;
});
</script>

<template>
  <span class="habit-week" role="img" :aria-label="readOut">
    <HabitSlot v-for="day in days" :key="day.date" :state="day.state" />
  </span>
</template>

<style scoped lang="scss">
.habit-week {
  display: flex;
  gap: 0.5rem;
  padding-top: 0.25rem;
}
</style>
