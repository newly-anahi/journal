import { reactive } from "vue";

import { trackBoxes } from "../drafts";
import { useTasks } from "./useTasks";

type NewTodo = { text: string; saving: boolean; failed: boolean };

// By day. Module-level: a box's text outlives its dialog.
const boxes = reactive(new Map<string, NewTodo>());

/** "Add a todo": its box, and the day last picked. It outlives its screen. */
export const newTodo = reactive({
  text: "",
  saving: false,
  failed: false,
  plannedDate: null as string | null,
});

// Resolves to the todo created, undefined when nothing was sent or it failed.
async function send(box: NewTodo, plannedDate: string | null) {
  const { createTask } = useTasks();
  const sent = box.text.trim();
  if (sent === "" || box.saving) return undefined;

  box.saving = true;
  box.failed = false;
  try {
    const created = await createTask(sent, plannedDate ?? undefined);
    // More may have been typed meanwhile.
    if (box.text.trim() === sent) box.text = "";
    return created;
  } catch {
    box.failed = true;
    return undefined;
  } finally {
    box.saving = false;
  }
}

/** Adds what "Add a todo" holds, to a day or to none. */
export function addNewTodo(plannedDate: string | null) {
  newTodo.plannedDate = plannedDate;
  return send(newTodo, plannedDate);
}

function boxOf(date: string): NewTodo {
  if (!boxes.has(date)) {
    boxes.set(date, { text: "", saving: false, failed: false });
  }
  return boxes.get(date)!;
}

async function add(date: string) {
  await send(boxOf(date), date);
}

const hasFailed = (date: string) => boxes.get(date)?.failed ?? false;

trackBoxes(() => [
  ...[...boxes].map(([date, box]) => ({ box, send: () => add(date) })),
  { box: newTodo, send: () => addNewTodo(newTodo.plannedDate) },
]);

/** The new todo typed for a day: its box, and adding it. */
export function useNewTodo() {
  return { boxOf, add, hasFailed };
}
