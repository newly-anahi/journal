<script setup lang="ts">
import { AddInput, Alert } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { Task, UpdateTaskBody } from "../api";
import { useAction } from "../composables/useAction";
import { useTasks } from "../composables/useTasks";
import { formatShortDay, formatShortWeekday } from "../dates";
import { taskSections } from "../taskSections";
import RetryButton from "./RetryButton.vue";
import TaskDayDialog from "./TaskDayDialog.vue";
import TaskDetailsDialog from "./TaskDetailsDialog.vue";
import TaskItem from "./TaskItem.vue";

// Loads its own data and shows its own errors. Checking a task off dates it `date`.
const props = defineProps<{ date: string }>();

const { tasks, loaded, loadTasks, createTask, updateTask, removeTask } =
  useTasks();
const { error, attempt, attemptOnce } = useAction();

// The task whose day is being picked.
const pickingId = ref<string | null>(null);
const picking = computed(() =>
  tasks.value.find((t) => t.id === pickingId.value),
);

// The task whose description and location are open.
const detailsId = ref<string | null>(null);
const detailed = computed(() =>
  tasks.value.find((t) => t.id === detailsId.value),
);

onMounted(() => {
  if (!loaded.value) attempt(loadTasks);
});

// The note beside a task planned for another day.
function carriedNote(task: Task): string | undefined {
  const planned = task.planned_date!;
  if (planned === props.date) return undefined;

  return `from ${formatShortWeekday(planned)}`;
}

function laterNote(task: Task): string {
  return formatShortDay(task.planned_date!);
}

const sections = computed(() => {
  const { forThisDay, anytime, later, doneThisDay } = taskSections(
    tasks.value,
    props.date,
  );

  const all = [
    {
      label: "For this day",
      done: false,
      rows: forThisDay.map((task) => ({ task, note: carriedNote(task) })),
    },
    {
      label: "Anytime",
      done: false,
      rows: anytime.map((task) => ({ task, note: undefined })),
    },
    {
      label: "Later",
      done: false,
      rows: later.map((task) => ({ task, note: laterNote(task) })),
    },
    {
      label: "Done this day",
      done: true,
      rows: doneThisDay.map((task) => ({ task, note: undefined })),
    },
  ];

  return all.filter((section) => section.rows.length > 0);
});

const hasOpen = computed(() => tasks.value.some((t) => t.done_date === null));

// Keyed by the whole write: a repeated tap is ignored, a different change to the same task is not.
function update(task: Task, body: UpdateTaskBody) {
  const key = `${task.id}:${JSON.stringify(body)}`;
  return attemptOnce(key, () => updateTask(task.id, body));
}

function toggle(task: Task, done: boolean) {
  return update(task, { done_date: done ? null : props.date });
}

function addTask(text: string) {
  return attempt(() => createTask({ text }));
}

function remove(task: Task) {
  return attemptOnce(`${task.id}:remove`, () => removeTask(task.id));
}
</script>

<template>
  <div class="task-sections">
    <Alert v-if="error !== null">{{ error }}</Alert>
    <RetryButton v-if="!loaded && error !== null" @click="attempt(loadTasks)" />
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <AddInput placeholder="Add a task..." :add="addTask" />
      <p v-if="!hasOpen" class="note">No open tasks.</p>

      <section
        v-for="section in sections"
        :key="section.label"
        class="task-section"
      >
        <h2 class="section-label">{{ section.label }}</h2>
        <TaskItem
          v-for="row in section.rows"
          :key="row.task.id"
          :task="row.task"
          :done="section.done"
          :note="row.note"
          @toggle="toggle(row.task, section.done)"
          @remove="remove(row.task)"
          @pick-day="pickingId = row.task.id"
          @open-details="detailsId = row.task.id"
        />
      </section>
    </template>

    <TaskDayDialog v-if="picking" :task="picking" @close="pickingId = null" />
    <TaskDetailsDialog
      v-if="detailed"
      :key="detailed.id"
      :task="detailed"
      @close="detailsId = null"
    />
  </div>
</template>

<style scoped lang="scss">
.task-sections {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  font-family: var(--font-sans);
}
.task-section {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.section-label {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
