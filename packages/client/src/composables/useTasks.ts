import { ref } from "vue";

import {
  api,
  type CreateTaskBody,
  type Task,
  type UpdateTaskBody,
} from "../api";
import { createDrafts } from "../drafts";
import { isGone } from "../errors";
import { createKeyedQueue } from "../keyedQueue";
import { createFirstLoad, createReload, createSharedLoad } from "../reload";

// Module-level singleton: every screen shares one list.
const tasks = ref<Task[]>([]);
const loaded = ref(false);
// One task's writes run in order: a late response would put old fields back.
const inOrder = createKeyedQueue();

// A todo added while it's out stays.
const firstLoad = createFirstLoad(tasks, () => api.task.list());

async function fetchTasks() {
  await firstLoad();
  loaded.value = true;
}

const loadTasks = createSharedLoad(fetchTasks);

const refreshTasks = createReload(tasks, () => api.task.list());

async function reloadTasks() {
  if (loaded.value) await refreshTasks();
  else await loadTasks();
}

async function createTask(body: CreateTaskBody) {
  const created = await api.task.create(body);

  // A reload, or an earlier send, may have listed it.
  const index = tasks.value.findIndex((t) => t.id === created.id);
  // Replaced, not pushed: the first load sees only that.
  if (index === -1) tasks.value = [...tasks.value, created];
  else tasks.value[index] = created;

  return created;
}

// A tick of a repeating task carries the next one's checklist, unticked.
// The server can't untick an encrypted one.
function withNextChecklist(id: string, body: UpdateTaskBody): UpdateTaskBody {
  const task = tasks.value.find((t) => t.id === id);
  if (typeof body.done_date !== "string" || task === undefined) return body;

  const repeat = body.repeat === undefined ? task.repeat : body.repeat;
  if (repeat === null) return body;

  const checklist = body.checklist ?? task.checklist;
  const unticked = checklist.map((item) => ({ ...item, done: false }));

  return { ...body, next_checklist: unticked };
}

function updateTask(id: string, body: UpdateTaskBody) {
  return inOrder(id, async () => {
    // Read when the write runs: an earlier one may have changed the task.
    const updated = await api.task.update(id, withNextChecklist(id, body));
    const index = tasks.value.findIndex((t) => t.id === id);
    if (index !== -1) tasks.value[index] = updated;

    // The next one appears, or goes.
    const ticked =
      typeof body.done_date === "string" && updated.repeat !== null;
    if (ticked || body.done_date === null) {
      // The change is saved, so a failed reload isn't its failure.
      void refreshTasks().catch(() => undefined);
    }
  });
}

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

/** null for a blank one, else as typed. */
export const blankToNull = (value: string | null | undefined) =>
  value?.trim() === "" ? null : value;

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

function removeTask(id: string) {
  return inOrder(id, async () => {
    await api.task.remove(id);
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
    latestTask,
    saveTask,
    changeTask,
    removeTask,
  };
}
