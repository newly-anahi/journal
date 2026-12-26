<script setup lang="ts">
import { Field } from "@journal/ui-common";
import { computed } from "vue";

import type { Habit } from "../api";
import { useToday } from "../composables/useToday";
import { habitWeeks } from "../habitWeek";
import HabitSlot from "./HabitSlot.vue";

// How a habit held up over its last twelve weeks, this week last.
const props = defineProps<{ habit: Habit }>();

const today = useToday();
const shown = computed(() => habitWeeks(props.habit, today.value));
</script>

<template>
  <div class="phone-habit-weeks">
    <Field label="Last 12 weeks" group>
      <div
        class="slots"
        role="img"
        :aria-label="`${shown.met} of ${shown.asked} weeks met`"
      >
        <HabitSlot
          v-for="week in shown.weeks"
          :key="week.start"
          :state="week.state"
        />
      </div>
    </Field>
  </div>
</template>

<style scoped lang="scss">
.slots {
  display: flex;
  justify-content: space-between;
  gap: 0.25rem;
}
</style>
