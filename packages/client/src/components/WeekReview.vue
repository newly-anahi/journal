<script setup lang="ts">
import { Alert, Button, Icon, IconButton } from "@journal/ui-common";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, onMounted } from "vue";

import { useAction } from "../composables/useAction";
import { useEntries } from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useMoods } from "../composables/useMoods";
import { useTasks } from "../composables/useTasks";
import { useWeekNotes } from "../composables/useWeekNotes";
import { formatWeekRange } from "../dates";
import { weekOf } from "../habitWeek";
import {
  countWrittenDays,
  shiftWeek,
  weekDoneTasks,
  weekHabits,
  weekStartOf,
} from "../weekReview";
import DayCell from "./DayCell.vue";
import WeekNoteBox from "./WeekNoteBox.vue";

// One week to look back on, with a box for what to change. Each source loads
// and fails on its own. The parent owns the week, given as its Monday.
defineProps<{ shownDate: string }>();

const emit = defineEmits<{ select: [date: string] }>();

const weekStart = defineModel<string>("weekStart", { required: true });

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

const entries = useEntries();
const habits = useHabits();
const tasks = useTasks();
const moods = useMoods();
const notes = useWeekNotes();
const habitsLoad = useAction();
const tasksLoad = useAction();

onMounted(() => {
  if (!habits.loaded.value) loadHabits();
  if (!tasks.loaded.value) loadTasks();
  moods.loadMoods();
  notes.loadNotes();
});

function loadHabits() {
  return habitsLoad.attempt(habits.loadHabits);
}

function loadTasks() {
  return tasksLoad.attempt(tasks.loadTasks);
}

const failures = computed(() => {
  const sources = [
    {
      name: "Entries",
      error: entries.loadError.value,
      retry: entries.loadEntries,
    },
    { name: "Moods", error: moods.loadError.value, retry: moods.loadMoods },
    {
      name: "Habits",
      error: habits.loaded.value ? null : habitsLoad.error.value,
      retry: loadHabits,
    },
    {
      name: "Tasks",
      error: tasks.loaded.value ? null : tasksLoad.error.value,
      retry: loadTasks,
    },
    { name: "Notes", error: notes.loadError.value, retry: notes.loadNotes },
  ];

  return sources.filter((source) => source.error !== null);
});

const today = computed(() => DateTime.now().toISODate());
const thisWeek = computed(() => weekStartOf(today.value));
const isThisWeek = computed(() => weekStart.value === thisWeek.value);

const days = computed(() => weekOf(weekStart.value));
const entryDates = computed(
  () => new Set(entries.entries.value.map((e) => e.entry_date)),
);
const writtenDays = computed(() =>
  countWrittenDays(entryDates.value, weekStart.value),
);
const habitRows = computed(() =>
  weekHabits(habits.habits.value, weekStart.value, isThisWeek.value),
);
const doneTasks = computed(() =>
  weekDoneTasks(tasks.tasks.value, weekStart.value),
);
const lastNote = computed(() => notes.noteOf(shiftWeek(weekStart.value, -1)));
</script>

<template>
  <div class="week-review">
    <div class="week-header">
      <IconButton
        aria-label="Previous week"
        @click="weekStart = shiftWeek(weekStart, -1)"
      >
        <Icon :icon="ChevronLeft" :size="20" />
      </IconButton>
      <h2 class="week-title">{{ formatWeekRange(weekStart) }}</h2>
      <IconButton
        aria-label="Next week"
        class="next-week"
        :disabled="isThisWeek"
        @click="weekStart = shiftWeek(weekStart, 1)"
      >
        <Icon :icon="ChevronRight" :size="20" />
      </IconButton>
      <Button v-if="!isThisWeek" @click="weekStart = thisWeek">
        This week
      </Button>
    </div>

    <div v-for="source in failures" :key="source.name" class="load-error">
      <Alert>{{ source.name }}: {{ source.error }}</Alert>
      <Button @click="source.retry">Try again</Button>
    </div>

    <template v-if="entries.loaded.value">
      <div class="days">
        <DayCell
          v-for="(day, index) in days"
          :key="day"
          :date="day"
          :weekday="WEEKDAY_LETTERS[index]"
          :written="entryDates.has(day)"
          :today="day === today"
          :shown="day === shownDate"
          :mood="moods.moods.value.get(day)"
          @click="emit('select', day)"
        />
      </div>
      <p class="note">{{ writtenDays }} of 7 days written</p>
    </template>
    <p v-else-if="entries.loadError.value === null" class="note">Loading…</p>

    <section v-if="habits.loaded.value && habitRows.length > 0">
      <h3 class="section-label">Habits</h3>
      <p v-for="row in habitRows" :key="row.habit.id" class="row">
        <span class="row-text">{{ row.habit.text }}</span>
        <span class="habit-count" :class="{ reached: row.reached }">
          {{ row.count }} of {{ row.habit.times_per_week }}
        </span>
      </p>
    </section>

    <section v-if="tasks.loaded.value && doneTasks.length > 0">
      <h3 class="section-label">Tasks done</h3>
      <p v-for="task in doneTasks" :key="task.id" class="row">
        <span class="row-text">{{ task.text }}</span>
      </p>
    </section>

    <section v-if="lastNote.trim() !== ''">
      <h3 class="section-label">You wanted to change</h3>
      <p class="last-note">{{ lastNote }}</p>
    </section>

    <section>
      <h3 class="section-label">What to change next week?</h3>
      <WeekNoteBox :key="weekStart" :week-start="weekStart" />
    </section>
  </div>
</template>

<style scoped lang="scss">
.week-review {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.week-header {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.week-title {
  flex: 1;
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.125rem;
  font-weight: 600;
  text-align: center;
}
.next-week:disabled {
  opacity: 0.35;
  cursor: default;
}
.load-error {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  align-items: center;
}
.days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.125rem;
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
  text-align: center;
}
.section-label {
  margin: 0 0 0.5rem;
  font-size: 0.7rem;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}
.row {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin: 0 0 0.25rem;
}
.row-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.habit-count {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
  white-space: nowrap;

  &.reached {
    color: var(--color-accent-strong);
    font-weight: 600;
  }
}
.last-note {
  margin: 0;
  font-family: var(--font-serif);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
