<script setup lang="ts">
import { computed } from "vue";

import { useEntries } from "../composables/useEntries";
import { useTasks } from "../composables/useTasks";
import { formatDayOfMonth, formatHeaderDay } from "../dates";
import { weekDays } from "../weekReview";

// The week's days so far: the todos done on each, and whether it has a page.
// Todos or pages not loaded are left out.
const props = defineProps<{ week: string; today: string }>();

const { tasks } = useTasks();
const { findEntry } = useEntries();

const days = computed(() =>
  weekDays(tasks.value, props.week, props.today).map((day) => ({
    ...day,
    written: findEntry(day.date) !== undefined,
  })),
);
</script>

<template>
  <div class="phone-week-days">
    <div v-for="day in days" :key="day.date" class="day">
      <RouterLink
        :to="{
          name: 'phone-day',
          params: { date: day.date },
          query: { from: 'week' },
        }"
        :aria-label="formatHeaderDay(day.date, today)"
        class="link"
      >
        {{ day.date === today ? "Today" : formatDayOfMonth(day.date) }}
      </RouterLink>
      <ul class="done">
        <li v-for="task in day.done" :key="task.id">
          <span aria-hidden="true">&#10003;</span>
          {{ task.text }}
        </li>
      </ul>
      <span v-if="day.written" class="written">diary</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-week-days > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.day {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}
.link {
  @include p.link;
  width: 3.5rem;
}
.done {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0.75rem 0 0;
  list-style: none;
  overflow-wrap: anywhere;

  li {
    padding-bottom: 0.5rem;
  }
}
.written {
  @include p.note;
  flex-shrink: 0;
  padding-top: 0.75rem;
}
</style>
