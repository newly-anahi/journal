<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useNotifications } from "../composables/useNotifications";
import { useToday } from "../composables/useToday";
import { habitNotifications } from "../notifications";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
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

function notifiedBy(habit: Habit): string | undefined {
  const holding = habitNotifications(notifications.value, habit.id);
  const names = [...new Set(holding.map((n) => n.name))];

  return names.length > 0 ? names.join(", ") : undefined;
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
      <Section>
        <AddRow label="Add a habit" @add="dialog = {}" />
        <PhoneHabitRow
          v-for="habit in active"
          :key="habit.id"
          :habit="habit"
          :date="today"
          :done="habit.done_dates.includes(today)"
          :schedule="scheduleOf(habit)"
          :note="notifiedBy(habit)"
          @open="dialog = { habit }"
        />
      </Section>
      <Section v-if="stopped.length > 0" title="Stopped">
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
      </Section>
    </template>

    <HabitDialog
      v-if="dialog"
      :habit="dialog.habit"
      show-weeks
      @close="dialog = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.note {
  @include p.note;
  margin: 0;
  padding: 0.75rem 0.25rem 0;
}
</style>
