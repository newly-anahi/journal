<script setup lang="ts">
import { AddRow, Alert } from "@journal/ui-common";
import { computed, onMounted } from "vue";

import type { Task } from "../api";
import { useAction } from "../composables/useAction";
import { useTasks } from "../composables/useTasks";
import HabitList from "./HabitList.vue";
import TaskItem from "./TaskItem.vue";

// Checking a task off backdates it to entryDate; the done list shows only that day.
const props = defineProps<{ entryDate: string }>();

const { tasks, loaded, loadTasks, createTask, updateTask, removeTask } =
  useTasks();
const { error, attempt } = useAction();

onMounted(() => {
  if (!loaded.value) attempt(loadTasks);
});

const notDone = computed(() => tasks.value.filter((t) => t.done_date === null));
// Only this entry's day -- other days' done tasks belong to their own entry.
const done = computed(() =>
  tasks.value.filter((t) => t.done_date === props.entryDate),
);

function toggle(task: Task, next: boolean) {
  return attempt(() =>
    updateTask(task.id, { done_date: next ? props.entryDate : null }),
  );
}

function saveText(task: Task, text: string) {
  return attempt(() => updateTask(task.id, { text }));
}

function addTask(text: string) {
  return attempt(() => createTask(text));
}

function remove(task: Task) {
  return attempt(() => removeTask(task.id));
}
</script>

<template>
  <section class="tasks-panel">
    <HabitList class="habit-list" :date="entryDate" />
    <Alert v-if="error !== null">{{ error }}</Alert>
    <div class="task-list">
      <div v-if="done.length > 0" class="done-section">
        <TaskItem
          v-for="task in done"
          :key="task.id"
          :task="task"
          done
          @toggle="toggle(task, false)"
          @remove="remove(task)"
        />
      </div>

      <TaskItem
        v-for="task in notDone"
        :key="task.id"
        :task="task"
        :done="false"
        @toggle="toggle(task, true)"
        @remove="remove(task)"
        @save-text="saveText(task, $event)"
      />

      <AddRow class="new-task" placeholder="Add a task..." @add="addTask" />
    </div>
  </section>
</template>

<style scoped lang="scss">
.tasks-panel {
  height: 100%;
  overflow-y: auto;
  padding: 1.5rem;
  box-sizing: border-box;
}
.habit-list {
  margin-bottom: 1rem;
}
.task-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.new-task {
  margin-top: 0.5rem;
}
.done-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--color-border-soft);
}
</style>
