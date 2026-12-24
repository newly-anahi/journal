import { ref } from "vue";

import { api, type Task, type UpdateTaskBody } from "../api";
import { createDrafts } from "../drafts";
import { createKeyedQueue } from "../keyedQueue";

// Module-level singleton: every entry's Task tab shares one list.
const tasks = ref<Task[]>([]);
const loaded = ref(false);
// One task's writes run in order: a late response would put old fields back.
const inOrder = createKeyedQueue();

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

/** Each task's edited text until the server has it, by task id. */
export const taskTextDrafts = createDrafts<string>((id, text) =>
  updateTask(id, { text }),
);

function removeTask(id: string) {
  return inOrder(id, async () => {
    await api.task.remove(id);
    taskTextDrafts.discard(id);
    tasks.value = tasks.value.filter((t) => t.id !== id);
  });
}

export function useTasks() {
  return { tasks, loaded, loadTasks, createTask, updateTask, removeTask };
}
