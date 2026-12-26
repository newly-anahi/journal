<script setup lang="ts">
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useNotifications } from "../composables/useNotifications";
import { useToday } from "../composables/useToday";
import { habitTimes } from "../notifications";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneHabitRow from "./PhoneHabitRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// Every habit, and "Add a habit". A tick counts for today. Stopped ones last.
const today = useToday();
const { habits, loaded, loadHabits } = useHabits();
const { error, load } = useLoad();
if (!loaded.value) load(loadHabits);

const sorted = computed(() => sortHabits(habits.value));
const active = computed(() => sorted.value.filter((h) => h.active));
const stopped = computed(() => sorted.value.filter((h) => !h.active));

function scheduleOf(habit: Habit): string {
  if (habit.times_per_week === 7) return "Every day";

  const days = habit.times_per_week === 1 ? "day" : "days";
  return `${habit.times_per_week} ${days} a week`;
}

const { notifications } = useNotifications();

function timesOf(habit: Habit): string | undefined {
  const times = habitTimes(notifications.value, habit.id);

  return times.length > 0 ? times.join(", ") : undefined;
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
    <template v-else>
      <div class="card">
        <PhoneAddRow label="Add a habit" @add="dialog = {}" />
        <PhoneHabitRow
          v-for="habit in active"
          :key="habit.id"
          :habit="habit"
          :date="today"
          :done="habit.done_dates.includes(today)"
          :schedule="scheduleOf(habit)"
          :note="timesOf(habit)"
          @open="dialog = { habit }"
        />
      </div>
      <template v-if="stopped.length > 0">
        <h2 class="heading">Stopped</h2>
        <div class="card">
          <PhoneHabitRow
            v-for="habit in stopped"
            :key="habit.id"
            :habit="habit"
            :date="today"
            :done="false"
            :schedule="scheduleOf(habit)"
            stopped
            @open="dialog = { habit }"
          />
        </div>
      </template>
    </template>

    <HabitDialog
      v-if="dialog"
      :habit="dialog.habit"
      show-block-time
      show-weeks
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
.heading {
  margin: 1rem 0 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-text-muted);
}
.note {
  @include p.note;
  margin: 0;
}
</style>
