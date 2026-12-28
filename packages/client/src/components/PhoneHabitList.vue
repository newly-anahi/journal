<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useNotifications } from "../composables/useNotifications";
import { useWhenArrived } from "../composables/usePage";
import { useToday } from "../composables/useToday";
import { habitNotifications } from "../notifications";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
import PhoneHabitRow from "./PhoneHabitRow.vue";
import PhoneList from "./PhoneList.vue";

// Every habit, and "Add a habit". A tick counts for today. Stopped ones last.
const emit = defineEmits<{ ready: [] }>();

const today = useToday();
const { habits, loaded, loadHabits } = useHabits();
const { error, load } = useLoad();
// Loading habits opens the week: not for a page standing by.
const whenArrived = useWhenArrived();
if (!loaded.value) whenArrived(() => load(loadHabits));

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
  <PhoneList
    class="phone-habit-list"
    :loaded="loaded"
    :error="error"
    name="Habits"
    :retry="() => load(loadHabits)"
    :is-empty="habits.length === 0"
    empty="Things you want to do each week. Tick each day you do one."
    @ready="emit('ready')"
  >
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

    <HabitDialog
      v-if="dialog"
      :habit="dialog.habit"
      show-weeks
      @close="dialog = null"
    />
  </PhoneList>
</template>
