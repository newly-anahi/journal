<script setup lang="ts">
import { computed } from "vue";

import { useHabits } from "../composables/useHabits";
import { formatShortWeekday } from "../dates";
import { sortHabits } from "../sort";
import { weekHabits } from "../weekReview";

// The habits of one week and the days each was done.
const props = defineProps<{ week: string; isThisWeek: boolean }>();

const { habits } = useHabits();

const rows = computed(() =>
  weekHabits(sortHabits(habits.value), props.week, props.isThisWeek),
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
    <div v-for="row in rows" :key="row.habit.id" class="habit">
      <span class="name">{{ row.habit.text }}</span>
      <small class="done">{{ daysDone(row.days) }}</small>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-week-habits > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.habit {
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
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
