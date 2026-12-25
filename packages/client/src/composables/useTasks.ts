import { ref } from "vue";

import { api, type Task, type UpdateTaskBody } from "../api";
import { createDrafts } from "../drafts";
import { createKeyedQueue } from "../keyedQueue";
import { createReload } from "../reload";

// Module-level singleton: every entry's Task tab shares one list.
const tasks = ref<Task[]>([]);
const loaded = ref(false);
// One task's writes run in order: a late response would put old fields back.
const inOrder = createKeyedQueue();

async function loadTasks() {
  tasks.value = await api.task.list();
  loaded.value = true;
}

const refreshTasks = createReload(tasks, () => api.task.list());

async function reloadTasks() {
  if (loaded.value) await refreshTasks();
  else await loadTasks();
}

async function createTask(text: string, plannedDate?: string) {
  const created = await api.task.create({ text, planned_date: plannedDate });
  // A reload may have brought it first.
  if (!tasks.value.some((t) => t.id === created.id)) tasks.value.push(created);
  return created;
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

/** Each task's tick and day until the server has them, by task id. */
export const taskChanges = createDrafts<UpdateTaskBody>(
  (id, body) => updateTask(id, body),
  "changes",
);

/** Sends a tick or a new day, kept until it works. Resolves to whether it did. */
async function changeTask(id: string, body: UpdateTaskBody) {
  taskChanges.schedule(id, { ...taskChanges.get(id), ...body });
  await taskChanges.flush(id);

  return taskChanges.get(id) === undefined;
}

function removeTask(id: string) {
  return inOrder(id, async () => {
    await api.task.remove(id);
    taskTextDrafts.discard(id);
    taskChanges.discard(id);
    tasks.value = tasks.value.filter((t) => t.id !== id);
  });
}

export function useTasks() {
  return {
    tasks,
    loaded,
    loadTasks,
    reloadTasks,
    createTask,
    updateTask,
    changeTask,
    removeTask,
  };
}
