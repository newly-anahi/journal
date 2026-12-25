import { reactive } from "vue";

import { useTasks } from "./useTasks";

type NewTodo = { text: string; saving: boolean; failed: boolean };

// By day. Module-level: a box's text outlives its dialog.
const boxes = reactive(new Map<string, NewTodo>());

/** The new todo typed for a day: its box, and adding it. */
export function useNewTodo() {
  const { createTask } = useTasks();

  function boxOf(date: string): NewTodo {
    if (!boxes.has(date)) {
      boxes.set(date, { text: "", saving: false, failed: false });
    }
    return boxes.get(date)!;
  }

  async function add(date: string) {
    const box = boxOf(date);
    const sent = box.text.trim();
    if (sent === "" || box.saving) return;

    box.saving = true;
    box.failed = false;
    try {
      await createTask(sent, date);
      // More may have been typed meanwhile.
      if (box.text.trim() === sent) box.text = "";
    } catch {
      box.failed = true;
    }
    box.saving = false;
  }

  const hasFailed = (date: string) => boxes.get(date)?.failed ?? false;

  return { boxOf, add, hasFailed };
}
