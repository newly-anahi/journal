<script setup lang="ts">
import { computed } from "vue";

import type { Habit } from "../api";
import { useToday } from "../composables/useToday";
import { habitWeeks } from "../habitWeek";
import HabitWeekSlot from "./HabitWeekSlot.vue";

// How a habit held up over its last twelve weeks, this week last.
const props = defineProps<{ habit: Habit }>();

const today = useToday();
const shown = computed(() => habitWeeks(props.habit, today.value));
</script>

<template>
  <div class="phone-habit-weeks">
    <span class="label">Last 12 weeks</span>
    <div
      class="slots"
      role="img"
      :aria-label="`${shown.met} of ${shown.asked} weeks met`"
    >
      <HabitWeekSlot
        v-for="week in shown.weeks"
        :key="week.start"
        :state="week.state"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.phone-habit-weeks {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.label {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.slots {
  display: flex;
  justify-content: space-between;
  gap: 0.25rem;
}
</style>
