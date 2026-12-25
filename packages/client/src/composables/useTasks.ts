import { ref, shallowReactive } from "vue";

import {
  api,
  type CreateTaskBody,
  type Task,
  type UpdateTaskBody,
} from "../api";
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

async function createTask(body: CreateTaskBody) {
  const created = await api.task.create(body);

  // A reload, or an earlier send, may have listed it.
  const index = tasks.value.findIndex((t) => t.id === created.id);
  if (index === -1) tasks.value.push(created);
  else tasks.value[index] = created;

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

async function updateUnlessGone(id: string, body: UpdateTaskBody) {
  try {
    await updateTask(id, body);
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the change is dropped.
    await refreshTasks();
  }
}

/** Each task's tick and day until the server has them, by task id. */
export const taskChanges = createDrafts<UpdateTaskBody>(
  updateUnlessGone,
  "changes",
);

export type TaskDetails = Pick<UpdateTaskBody, "description" | "location">;

// Not trimmed otherwise: that would eat a space while typing pauses mid-sentence.
export const blankToNull = (value: string | null | undefined) =>
  value?.trim() === "" ? null : value;

/** Each task's edited description and location until the server has them, by task id. */
export const taskDetailsDrafts = createDrafts<TaskDetails>((id, details) =>
  updateUnlessGone(id, {
    description: blankToNull(details.description),
    location: blankToNull(details.location),
  }),
);

/** The task's description and location as last typed, saved or not. "" for none. */
export function detailsOf(task: Task) {
  const draft = taskDetailsDrafts.get(task.id);
  const latest = (field: keyof TaskDetails): string => {
    const unsaved = draft?.[field];
    return (unsaved === undefined ? task[field] : unsaved) ?? "";
  };

  return { description: latest("description"), location: latest("location") };
}

/** Sends a tick or a new day, kept until it works. Resolves to whether it did. */
async function changeTask(id: string, body: UpdateTaskBody) {
  taskChanges.schedule(id, { ...taskChanges.get(id), ...body });
  await taskChanges.flush(id);

  return taskChanges.get(id) === undefined;
}

/** The task with its ticks and days still waiting. */
function latestTask(task: Task): Task {
  return { ...task, ...taskChanges.get(task.id) };
}

/** Sends `changed` with what waits, at once. A failure keeps what was waiting. */
async function saveTask(id: string, changed: UpdateTaskBody) {
  const waiting = taskChanges.get(id);
  // Nothing old is left to send over this later.
  taskChanges.discard(id);

  try {
    await updateTask(id, { ...waiting, ...changed });
  } catch (e) {
    if (waiting) {
      taskChanges.schedule(id, { ...waiting, ...taskChanges.get(id) });
    }
    throw e;
  }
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
    taskDetailsDrafts.discard(id);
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
    latestTask,
    saveTask,
    changeTask,
    removeTask,
    retryRemove,
    isDeleteFailed,
  };
}
