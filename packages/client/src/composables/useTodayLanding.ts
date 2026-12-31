import { DateTime } from "luxon";
import { nextTick, watch } from "vue";

import type { TodayRow } from "../notificationTap";
import { useTappedPlace } from "./useNotificationTap";

// Brings into view what `row` names. What didn't load isn't there: the screen
// says so itself.
const bring = (row: TodayRow, root: Element, addTodo: () => void) => {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector);
  const show = (selector: string, block: ScrollLogicalPosition) => {
    find(selector)?.scrollIntoView({ block });
  };

  if ("section" in row) {
    show(`.phone-day-${row.section}`, "start");
    return;
  }
  if ("todoId" in row) {
    show(`[data-todo="${row.todoId}"]`, "center");
    return;
  }

  if (row.quickAdd === "todo") {
    show(".phone-day-todos", "start");
    addTodo();
    return;
  }

  if (row.quickAdd === "diary") {
    const box = root.querySelector<HTMLTextAreaElement>(
      ".phone-day-diary textarea.page",
    );
    if (box === null) return show(".diary-section", "start");

    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
    box.scrollIntoView({ block: "end" });
    return;
  }

  const record = find(".phone-day-diary .record button");
  if (record === null) return show(".diary-section", "start");

  record.scrollIntoView({ block: "center" });
  // Focused, never clicked: a kept tap mustn't turn the microphone on.
  record.focus({ preventScroll: true });
};

/**
 * Takes what a tap asked of Today, once, when `isShown`, and brings it into
 * view. Only today's screen takes it: `date` is the screen's.
 */
export function useTodayLanding(screen: {
  date: string;
  isShown: () => boolean;
  root: () => Element | null | undefined;
  /** Opens a new todo's form, as "Add a todo" does. */
  addTodo: () => void;
}) {
  const { todayRow } = useTappedPlace();

  watch(
    [todayRow, screen.isShown],
    async () => {
      const row = todayRow.value;
      if (row === null || !screen.isShown()) return;
      // Another day's screen leaves it for today's.
      if (screen.date !== DateTime.now().toISODate()) return;

      todayRow.value = null;
      await nextTick();

      const root = screen.root();
      if (root) bring(row, root, screen.addTodo);
    },
    { immediate: true, flush: "post" },
  );
}
