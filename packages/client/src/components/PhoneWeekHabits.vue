<script setup lang="ts">
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { formatShortWeekday } from "../dates";
import { weekHabits } from "../weekReview";
import HabitDialog from "./HabitDialog.vue";

// The habits of one week and the days each was done. A tap opens one.
const props = defineProps<{ week: string; isThisWeek: boolean }>();

const { habits } = useHabits();

// The open dialog: without a habit it adds one.
const dialog = ref<{ habit?: Habit } | null>(null);

const rows = computed(() =>
  weekHabits(habits.value, props.week, props.isThisWeek),
);

function daysDone(days: string[]): string {
  if (days.length === 0) return "Not yet";

  return days.map(formatShortWeekday).join(" ");
}
</script>

<template>
  <div class="phone-week-habits">
    <p v-if="rows.length === 0" class="empty">
      {{ isThisWeek ? "Nothing yet" : "Nothing" }}
    </p>
    <button
      v-for="row in rows"
      :key="row.habit.id"
      type="button"
      class="habit"
      @click="dialog = { habit: row.habit }"
    >
      <span class="name">{{ row.habit.text }}</span>
      <small class="done">{{ daysDone(row.days) }}</small>
    </button>
    <button v-if="isThisWeek" type="button" class="add" @click="dialog = {}">
      <span class="plus" aria-hidden="true">+</span>
      <span>Add a habit</span>
    </button>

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

.phone-week-habits > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.habit {
  @include p.bare;
  @include p.row;
}
.name {
  flex: 1;
  min-width: 0;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;
}
.done {
  @include p.note;
  text-align: right;
}
.add {
  @include p.bare;
  @include p.row;
  color: var(--color-text-muted);
}
.plus {
  width: 22px;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
  text-align: center;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
