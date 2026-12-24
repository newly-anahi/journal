<script setup lang="ts">
import { AddRow, Alert, Button } from "@journal/ui-common";
import { computed, onMounted } from "vue";

import type { Task } from "../api";
import HabitList from "../components/HabitList.vue";
import TaskItem from "../components/TaskItem.vue";
import { useAction } from "../composables/useAction";
import { useDateParam } from "../composables/useDateParam";
import { useTasks } from "../composables/useTasks";

// Needs no entry: a task links to a day by its done_date. Open tasks have no
// done_date; a task done on another day shows on neither list here.
const { tasks, loaded, loadTasks, createTask, updateTask, removeTask } =
  useTasks();
const { error, attempt, attemptOnce } = useAction();
const date = useDateParam();

onMounted(() => {
  if (!loaded.value) attempt(loadTasks);
});

const open = computed(() => tasks.value.filter((t) => t.done_date === null));
const doneThisDay = computed(() =>
  tasks.value.filter((t) => t.done_date === date.value),
);

function toggle(task: Task, next: boolean) {
  return attemptOnce(task.id, () =>
    updateTask(task.id, { done_date: next ? date.value : null }),
  );
}

function saveText(task: Task, text: string) {
  return attemptOnce(task.id, () => updateTask(task.id, { text }));
}

function addTask(text: string) {
  return attempt(() => createTask(text));
}

function remove(task: Task) {
  return attemptOnce(task.id, () => removeTask(task.id));
}
</script>

<template>
  <div class="phone-todos">
    <HabitList :date="date" />
    <Alert v-if="error !== null">{{ error }}</Alert>
    <Button v-if="!loaded && error !== null" @click="attempt(loadTasks)">
      Try again
    </Button>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <AddRow placeholder="Add a task..." @add="addTask" />

      <section class="task-list">
        <p v-if="open.length === 0" class="note">No open tasks.</p>
        <TaskItem
          v-for="task in open"
          :key="task.id"
          :task="task"
          :done="false"
          @toggle="toggle(task, true)"
          @remove="remove(task)"
          @save-text="saveText(task, $event)"
        />
      </section>

      <section v-if="doneThisDay.length > 0" class="task-list">
        <h2 class="section-label">Done this day</h2>
        <TaskItem
          v-for="task in doneThisDay"
          :key="task.id"
          :task="task"
          done
          @toggle="toggle(task, false)"
          @remove="remove(task)"
        />
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss">
.phone-todos {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  font-family: var(--font-sans);
}
.task-list {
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
