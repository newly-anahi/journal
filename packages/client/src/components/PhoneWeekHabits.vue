<script setup lang="ts">
import { computed } from "vue";

import { useHabits } from "../composables/useHabits";
import { formatIsoWeekday } from "../dates";
import { weekOf, type SlotState } from "../habitWeek";
import { sortHabits } from "../sort";
import { weekHabits, type HabitRow } from "../weekReview";
import HabitSlot from "./HabitSlot.vue";

// The habits of one week, a slot per day under its letter.
const props = defineProps<{
  week: string;
  isThisWeek: boolean;
  today: string;
}>();

const { habits } = useHabits();

const days = computed(() =>
  weekOf(props.week).map((date, index) => {
    const name = formatIsoWeekday(index + 1);
    return { date, name, letter: name.slice(0, 1) };
  }),
);

const slotState = (row: HabitRow, date: string): SlotState => {
  if (!row.days.includes(date)) return "empty";

  return row.met ? "met" : "partial";
};

// "Run, done Mon, Wed, Thu, goal met".
const readOut = (row: HabitRow): string => {
  const done = days.value.filter((day) => row.days.includes(day.date));
  const names = done.map((day) => day.name).join(", ");
  const said = done.length === 0 ? "not done" : `done ${names}`;

  return [row.habit.text, said, ...(row.met ? ["goal met"] : [])].join(", ");
};

const rows = computed(() => {
  const listed = weekHabits(
    sortHabits(habits.value),
    props.week,
    props.isThisWeek,
  );

  return listed.map((row) => ({
    id: row.habit.id,
    text: row.habit.text,
    label: readOut(row),
    slots: days.value.map(({ date }) => ({
      date,
      state: slotState(row, date),
    })),
  }));
});
</script>

<template>
  <div class="phone-week-habits">
    <p v-if="habits.length === 0" class="empty">
      No habits yet
      <RouterLink
        :to="{ name: 'phone-lists', query: { list: 'habits' } }"
        class="link"
        replace
      >
        Add one
      </RouterLink>
    </p>
    <p v-else-if="rows.length === 0" class="empty">
      {{ isThisWeek ? "Nothing yet" : "Nothing" }}
    </p>
    <template v-else>
      <div class="habit letters" aria-hidden="true">
        <span />
        <span
          v-for="day in days"
          :key="day.date"
          class="letter"
          :class="{ today: day.date === today }"
        >
          {{ day.letter }}
        </span>
      </div>
      <div
        v-for="row in rows"
        :key="row.id"
        class="habit"
        role="img"
        :aria-label="row.label"
      >
        <span class="name">{{ row.text }}</span>
        <HabitSlot
          v-for="slot in row.slots"
          :key="slot.date"
          :state="slot.state"
        />
      </div>
    </template>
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
  grid-template-columns: minmax(0, 1fr) repeat(7, 1rem);
  align-items: center;
  gap: 0.5rem;
  min-height: 32px;
}
.name {
  padding-block: 0.25rem;
  overflow-wrap: anywhere;
}
.letter {
  @include p.note;
  text-align: center;

  &.today {
    color: var(--color-text);
    font-weight: 700;
  }
}
.empty {
  @include p.note;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0;
  min-height: 48px;
}
.link {
  @include p.link;
}
</style>
