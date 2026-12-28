<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";

import type { Task } from "../api";
import { isFavorite, isWritten, useEntries } from "../composables/useEntries";
import { useTasks } from "../composables/useTasks";
import { formatDayOfMonth, formatHeaderDay, formatTime } from "../dates";
import { addedElsewhere } from "../dayTodos";
import { weekDays } from "../weekReview";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import RoseIcon from "./RoseIcon.vue";

// The week's days, each opening: its todos and whether it has a page.
// From today on, each has a "+" for a todo on it.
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

// The day whose "+" opened the form.
const addingOn = ref<string | null>(null);
// Where one went that no day here lists, said under the day tapped.
const elsewhere = ref<{ under: string; note: string } | null>(null);

function add(date: string) {
  elsewhere.value = null;
  addingOn.value = date;
}

function onAdded(task: Task) {
  const isListed = days.value.some((day) =>
    day.todos.some((todo) => todo.id === task.id),
  );
  if (isListed) return;

  const note = addedElsewhere(task, props.today);
  elsewhere.value = { under: addingOn.value!, note };
}
</script>

<template>
  <div
    v-for="day in days"
    :key="day.date"
    class="phone-week-day"
    :class="{ today: day.date === today }"
    :aria-current="day.date === today ? 'date' : undefined"
  >
    <ListRow opens @open="open(day.date)">
      <strong v-if="day.date === today">Today</strong>
      <template v-else>{{ formatDayOfMonth(day.date) }}</template>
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
      <template v-if="day.date >= today" #end>
        <button
          type="button"
          class="add"
          :aria-label="`Add a todo for ${formatHeaderDay(day.date, today)}`"
          @click="add(day.date)"
        >
          +
        </button>
      </template>
    </ListRow>
    <p v-if="elsewhere?.under === day.date" class="elsewhere" role="status">
      {{ elsewhere.note }}
    </p>
  </div>
  <PhoneTodoDialog
    v-if="addingOn !== null"
    :day="addingOn"
    @close="addingOn = null"
    @added="onAdded"
  />
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// Tinted to the card's edges, its text where the others' is.
.today {
  position: relative;
  isolation: isolate;

  &::before {
    content: "";
    position: absolute;
    inset: 0 -0.75rem;
    z-index: -1;
    background: p.today-tint(var(--color-surface-raised));
  }

  // Inside the card's round corners.
  &:first-child::before {
    border-radius: 13px 13px 0 0;
  }
  &:last-child::before {
    border-radius: 0 0 13px 13px;
  }
}
// The "+" of an add row.
.add {
  @include p.bare;
  flex-shrink: 0;
  width: r.$touch-target;
  min-height: r.$touch-target;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
  text-align: center;
}
.elsewhere {
  @include p.note;
  margin: 0;
  padding-bottom: 0.75rem;
}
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
