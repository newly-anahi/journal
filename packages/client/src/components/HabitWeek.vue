<script setup lang="ts">
import { computed } from "vue";

import type { Habit } from "../api";
import { useToday } from "../composables/useToday";
import { formatShortWeekday } from "../dates";
import { isWeekMet, weekOf, type SlotState } from "../habitWeek";
import HabitSlot from "./HabitSlot.vue";

// The week `date` falls in as seven drawings, Sunday first.
const props = defineProps<{
  habit: Habit;
  date: string;
  /** The day underlined, if the week holds it. */
  marked?: string;
}>();

const today = useToday();
const met = computed(() => isWeekMet(props.habit, props.date));
const days = computed(() =>
  weekOf(props.date).map((date) => {
    const done = props.habit.done_dates.includes(date);
    const filled: SlotState = met.value ? "met" : "partial";
    const blank: SlotState = date > today.value ? "coming" : "empty";

    return { date, done, state: done ? filled : blank };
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
  <span class="habit-week" :class="{ met }" role="img" :aria-label="readOut">
    <HabitSlot
      v-for="day in days"
      :key="day.date"
      :state="day.state"
      :class="{ marked: day.date === marked }"
    />
  </span>
</template>

<style scoped lang="scss">
.habit-week {
  display: flex;
  gap: 0.25rem;
  padding-top: 0.25rem;

  // A met week's seeds too.
  &.met .habit-slot {
    color: var(--color-special);
  }
}
.marked {
  box-shadow: 0 2px 0 currentColor;
}
</style>
