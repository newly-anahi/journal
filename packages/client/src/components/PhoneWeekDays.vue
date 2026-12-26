<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";
import { useRouter } from "vue-router";

import { isFavorite, useEntries } from "../composables/useEntries";
import { useTasks } from "../composables/useTasks";
import { formatDayOfMonth } from "../dates";
import { weekDays } from "../weekReview";
import FavoriteMark from "./FavoriteMark.vue";

// The week's days so far, each opening: its done todos and whether it has a page.
// Todos or pages not loaded are left out.
const props = defineProps<{ week: string; today: string }>();

const router = useRouter();
const { tasks } = useTasks();
const { findEntry } = useEntries();

const days = computed(() =>
  weekDays(tasks.value, props.week, props.today).map((day) => ({
    ...day,
    written: findEntry(day.date) !== undefined,
    favorite: isFavorite(day.date),
  })),
);

function open(date: string) {
  const query = { from: "week" };
  return router.push({ name: "phone-day", params: { date }, query });
}
</script>

<template>
  <div class="phone-week-days">
    <ListRow v-for="day in days" :key="day.date" opens @open="open(day.date)">
      {{ day.date === today ? "Today" : formatDayOfMonth(day.date) }}
      <template v-if="day.done.length > 0" #below>
        <span v-for="task in day.done" :key="task.id" class="done">
          <span aria-hidden="true">&#10003;</span>
          {{ task.text }}
        </span>
      </template>
      <template v-if="day.written || day.favorite" #note>
        <span class="marks">
          <span v-if="day.favorite" role="img" aria-label="favorite">
            <FavoriteMark filled :size="14" />
          </span>
          <span
            v-if="day.written"
            class="written"
            role="img"
            aria-label="has a page"
          />
        </span>
      </template>
    </ListRow>
  </div>
</template>

<style scoped lang="scss">
.phone-week-days > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.done {
  color: var(--color-text);
  font-size: 0.875rem;
}
.marks {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
// A picture that only says something, so not rose.
.marks .favorite-mark {
  color: var(--color-flower);
}
.written {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--color-flower);
}
</style>
