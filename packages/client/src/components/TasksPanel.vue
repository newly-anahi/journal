<script setup lang="ts">
import { Alert, Button, Icon, TextInput } from "@journal/ui-common";
import { Plus } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";

import { useEntries } from "../composables/useEntries";
import { useTasks } from "../composables/useTasks";
import TaskItem from "./TaskItem.vue";

// Always embedded in an entry's panel -- checking a task off backdates it to
// entryDate instead of today, and the done list narrows to just this day.
const props = defineProps<{ entryId: string; entryDate: string }>();

const { tasks, loaded, loadTasks, createTask, updateTask, removeTask } =
  useTasks();
const { entries } = useEntries();
const error = ref<string | null>(null);
const newTaskText = ref("");

onMounted(() => {
  if (!loaded.value) loadTasks().catch((e) => (error.value = String(e)));
});

const notDone = computed(() => tasks.value.filter((t) => !t.done_date));
// Only this entry's day -- other days' done tasks belong to their own entry.
const done = computed(() =>
  tasks.value.filter((t) => t.done_date === props.entryDate),
);

// The entry a done task's done_date implicitly links to, if that entry has
// been loaded (see useEntries) -- entries are one-per-day, so this is never
// ambiguous. No match (e.g. done today, no entry for today yet) -> no link.
function linkedEntry(doneDate: string) {
  return entries.value.find((e) => e.entry_date === doneDate);
}

async function toggle(id: string, next: boolean) {
  try {
    await updateTask(
      id,
      next ? { done: true, entry_date: props.entryDate } : { done: false },
    );
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function saveText(id: string, text: string) {
  const trimmed = text.trim();
  if (!trimmed) return;
  try {
    await updateTask(id, { text: trimmed });
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function addTask() {
  const text = newTaskText.value.trim();
  if (!text) return;
  try {
    await createTask(text);
    newTaskText.value = "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function remove(id: string) {
  try {
    await removeTask(id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <section class="tasks-panel">
    <Alert v-if="error">{{ error }}</Alert>
    <div class="task-list">
      <div v-if="done.length > 0" class="done-section">
        <TaskItem
          v-for="task in done"
          :key="task.id"
          :task="task"
          done
          :linked-entry="linkedEntry(task.done_date!)"
          @toggle="toggle(task.id, false)"
          @remove="remove(task.id)"
        />
      </div>

      <TaskItem
        v-for="task in notDone"
        :key="task.id"
        :task="task"
        :done="false"
        @toggle="toggle(task.id, true)"
        @remove="remove(task.id)"
        @update-text="task.text = $event"
        @save-text="saveText(task.id, task.text)"
      />

      <div class="new-task">
        <TextInput
          v-model="newTaskText"
          placeholder="Add a task..."
          @keyup.enter="addTask"
        />
        <Button @click="addTask">
          <Icon :icon="Plus" :size="14" />
          Add
        </Button>
      </div>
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
.task-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.new-task {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;

  .text-input {
    flex: 1;
  }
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
