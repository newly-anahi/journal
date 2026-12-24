import { ref } from "vue";

import { api, type Task, type UpdateTaskBody } from "../api";

// Module-level singleton: every entry's Task tab shares one list.
const tasks = ref<Task[]>([]);
const loaded = ref(false);
// The last write queued for each task id.
const writes = new Map<string, Promise<unknown>>();

// One task's writes run in order: a late response would put old fields back.
function inOrder(id: string, write: () => Promise<void>) {
  const previous = writes.get(id) ?? Promise.resolve();
  // A failed write was already reported to whoever made it.
  const next = previous.catch(() => undefined).then(write);
  writes.set(id, next);

  return next;
}

async function loadTasks() {
  tasks.value = await api.task.list();
  loaded.value = true;
}

async function createTask(text: string) {
  const created = await api.task.create({ text });
  tasks.value.push(created);
}

function updateTask(id: string, body: UpdateTaskBody) {
  return inOrder(id, async () => {
    const updated = await api.task.update(id, body);
    const index = tasks.value.findIndex((t) => t.id === id);
    if (index !== -1) tasks.value[index] = updated;
  });
}

function removeTask(id: string) {
  return inOrder(id, async () => {
    await api.task.remove(id);
    tasks.value = tasks.value.filter((t) => t.id !== id);
  });
}

export function useTasks() {
  return { tasks, loaded, loadTasks, createTask, updateTask, removeTask };
}
