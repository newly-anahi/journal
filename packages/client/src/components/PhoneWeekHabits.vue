<script setup lang="ts">
import { AddRow } from "@journal/ui-common";
import { computed, ref } from "vue";

import { useHabits } from "../composables/useHabits";
import { formatShortWeekday } from "../dates";
import { weekOf } from "../habitWeek";
import { sortHabits } from "../sort";
import { weekHabits } from "../weekReview";
import HabitDialog from "./HabitDialog.vue";
import HabitWeek from "./HabitWeek.vue";

// The habits of one week, each day's drawing under its letter.
const props = defineProps<{
  week: string;
  isThisWeek: boolean;
  today: string;
}>();

const { habits } = useHabits();

const adding = ref(false);

const days = computed(() =>
  weekOf(props.week).map((date) => {
    return { date, letter: formatShortWeekday(date).slice(0, 1) };
  }),
);

const rows = computed(() =>
  weekHabits(sortHabits(habits.value), props.week, props.isThisWeek),
);
</script>

<template>
  <div class="phone-week-habits">
    <AddRow
      v-if="habits.length === 0"
      label="Add a habit"
      @add="adding = true"
    />
    <p v-else-if="rows.length === 0" class="empty">
      {{ isThisWeek ? "Nothing yet" : "Nothing" }}
    </p>
    <template v-else>
      <div class="habit" aria-hidden="true">
        <span />
        <span class="letters">
          <span
            v-for="day in days"
            :key="day.date"
            class="letter"
            :class="{ today: day.date === today }"
          >
            {{ day.letter }}
          </span>
        </span>
      </div>
      <div v-for="row in rows" :key="row.habit.id" class="habit">
        <span class="name">{{ row.habit.text }}</span>
        <HabitWeek :habit="row.habit" :date="week" />
      </div>
    </template>
    <HabitDialog v-if="adding" @close="adding = false" />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-week-habits > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
// One grid for every row, so the slots line up under the letters.
.habit {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  min-height: 32px;
}
// Spaced as `HabitWeek`'s drawings, a letter as wide as one.
.letters {
  display: flex;
  gap: 0.25rem;
}
.habit .habit-week {
  padding-top: 0;
}
.name {
  padding-block: 0.25rem;
  overflow-wrap: anywhere;
}
.letter {
  @include p.note;
  width: 1.125rem;
  text-align: center;

  &.today {
    color: var(--color-text);
    font-weight: 700;
  }
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
