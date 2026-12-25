import { ref, shallowReactive } from "vue";

import { api, type Task, type UpdateTaskBody } from "../api";
import { createDrafts, trackUnsaved } from "../drafts";
import { isGone } from "../errors";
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
export const taskChanges = createDrafts<UpdateTaskBody>(async (id, body) => {
  try {
    await updateTask(id, body);
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the change is dropped.
    await refreshTasks();
  }
}, "changes");

/** Sends a tick or a new day, kept until it works. Resolves to whether it did. */
async function changeTask(id: string, body: UpdateTaskBody) {
  taskChanges.schedule(id, { ...taskChanges.get(id), ...body });
  await taskChanges.flush(id);

  return taskChanges.get(id) === undefined;
}

// The deletes that failed, by task id. Only a tap sends one again.
const failedDeletes = shallowReactive(new Set<string>());
const isDeleteFailed = (id: string) => failedDeletes.has(id);

function removeTask(id: string) {
  return inOrder(id, async () => {
    failedDeletes.delete(id);
    try {
      await api.task.remove(id);
    } catch (e) {
      failedDeletes.add(id);
      throw e;
    }
    taskTextDrafts.discard(id);
    taskChanges.discard(id);
    tasks.value = tasks.value.filter((t) => t.id !== id);
  });
}

// Its row, or the strip, says so: nothing more to do with a failure here.
const retryRemove = (id: string) => removeTask(id).catch(() => {});

trackUnsaved({
  kind: "changes",
  hasUnsaved: () => failedDeletes.size > 0,
  hasFailed: () => failedDeletes.size > 0,
  retry: () => [...failedDeletes].forEach(retryRemove),
});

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
    retryRemove,
    isDeleteFailed,
  };
}
