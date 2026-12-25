<script setup lang="ts">
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useToday } from "../composables/useToday";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneHabitRow from "./PhoneHabitRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// Every habit, and "Add a habit". A tick counts for today.
const today = useToday();
const { habits, loaded, loadHabits } = useHabits();
const { error, load } = useLoad();
if (!loaded.value) load(loadHabits);

const sorted = computed(() => sortHabits(habits.value));

function scheduleOf(habit: Habit): string {
  if (habit.times_per_week === 7) return "Every day";

  const days = habit.times_per_week === 1 ? "day" : "days";
  return `${habit.times_per_week} ${days} a week`;
}

// The open dialog: without a habit it adds one.
const dialog = ref<{ habit?: Habit } | null>(null);
</script>

<template>
  <div class="phone-habit-list">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`Habits didn't load: ${error}`"
      :retry="() => load(loadHabits)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <div v-else class="card">
      <PhoneAddRow label="Add a habit" @add="dialog = {}" />
      <PhoneHabitRow
        v-for="habit in sorted"
        :key="habit.id"
        :habit="habit"
        :date="today"
        :done="habit.done_dates.includes(today)"
        :schedule="scheduleOf(habit)"
        @open="dialog = { habit }"
      />
    </div>

    <HabitDialog
      v-if="dialog"
      :habit="dialog.habit"
      show-block-time
      @close="dialog = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.card {
  @include p.card;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.note {
  @include p.note;
  margin: 0;
}
</style>
