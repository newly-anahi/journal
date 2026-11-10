import { ref } from "vue";

import { api, type Task, type UpdateTaskBody } from "../api";

// Module-level singleton: every entry's Task tab shares one list.
const tasks = ref<Task[]>([]);
const loaded = ref(false);

async function loadTasks() {
  tasks.value = await api.task.list();
  loaded.value = true;
}

async function createTask(text: string) {
  const created = await api.task.create({ text });
  tasks.value.push(created);
}

async function updateTask(id: string, body: UpdateTaskBody) {
  const updated = await api.task.update(id, body);
  const index = tasks.value.findIndex((t) => t.id === id);
  if (index !== -1) tasks.value[index] = updated;
}

async function removeTask(id: string) {
  await api.task.remove(id);
  tasks.value = tasks.value.filter((t) => t.id !== id);
}

export function useTasks() {
  return { tasks, loaded, loadTasks, createTask, updateTask, removeTask };
}
