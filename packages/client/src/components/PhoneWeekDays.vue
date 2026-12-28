<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";
import { useRouter } from "vue-router";

import { isFavorite, isWritten, useEntries } from "../composables/useEntries";
import { useTasks } from "../composables/useTasks";
import { formatDayOfMonth, formatTime } from "../dates";
import { weekDays } from "../weekReview";
import RoseIcon from "./RoseIcon.vue";

// The week's days, each opening: its todos and whether it has a page.
// Todos or pages not loaded are left out.
const props = defineProps<{ week: string; today: string }>();

const router = useRouter();
const { tasks } = useTasks();
const { findEntry } = useEntries();

const days = computed(() =>
  weekDays(tasks.value, props.week, props.today).map((day) => {
    const entry = findEntry(day.date);
    const written = entry !== undefined && isWritten(entry);

    return { ...day, written, favorite: isFavorite(day.date) };
  }),
);

function open(date: string) {
  const query = { from: "week" };
  return router.push({ name: "phone-day", params: { date }, query });
}
</script>

<template>
  <ListRow v-for="day in days" :key="day.date" opens @open="open(day.date)">
    {{ day.date === today ? "Today" : formatDayOfMonth(day.date) }}
    <template v-if="day.todos.length > 0" #below>
      <span v-for="task in day.todos" :key="task.id" class="todo">
        <span v-if="task.done_date !== null" role="img" aria-label="done">
          &#10003;
        </span>
        <span v-else role="img" aria-label="open">&#9675;</span>
        {{ task.text }}
        <template v-if="task.timing && task.planned_date === day.date">
          {{ formatTime(task.timing.time) }}
        </template>
      </span>
    </template>
    <template v-if="day.written || day.favorite" #note>
      <span class="marks">
        <span
          v-if="day.favorite"
          class="favorite"
          role="img"
          :aria-label="day.written ? 'favorite, has a page' : 'favorite'"
        >
          <RoseIcon name="rose" :size="16" />
        </span>
        <span v-else role="img" aria-label="has a page">
          <RoseIcon name="petal" :size="12" />
        </span>
      </span>
    </template>
  </ListRow>
</template>

<style scoped lang="scss">
.todo {
  color: var(--color-text);
  font-size: 0.875rem;
}
.marks {
  display: inline-flex;
  align-items: center;
  color: var(--color-flower);
}
.favorite {
  color: var(--color-special);
}
</style>
