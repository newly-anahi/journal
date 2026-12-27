import { DateTime } from "luxon";
import { computed, onScopeDispose, ref, shallowReactive } from "vue";

import { readHeld, storedHeld, toggled } from "../heldRows";
import { useToday } from "./useToday";

const STORAGE_KEY = "held-rows";

// Module-level: the todos and the habits share it.
const stored = ref<string | null>(null);
// The ids each section shows open.
const shownLists = shallowReactive(new Set<() => string[]>());

const toggle = (id: string): void => {
  const day = DateTime.now().toISODate();
  const value = localStorage.getItem(STORAGE_KEY);
  const next = storedHeld(day, toggled(readHeld(value, day), id));

  localStorage.setItem(STORAGE_KEY, next);
  stored.value = next;
};

/** Ends the hold on `id`, if it's held today. */
export const endHold = (id: string): void => {
  const value = localStorage.getItem(STORAGE_KEY);
  const held = readHeld(value, DateTime.now().toISODate());

  if (held.includes(id)) toggle(id);
};

/** What's held today, for one section of rows, until the calling scope ends. */
export function useHeld() {
  stored.value = localStorage.getItem(STORAGE_KEY);
  // Read again as the day goes: a hold ends at midnight.
  const today = useToday();
  const ids = computed(() => new Set(readHeld(stored.value, today.value)));

  /** The ids of the rows this section shows that aren't done. */
  function show(openIds: () => string[]) {
    shownLists.add(openIds);
    onScopeDispose(() => shownLists.delete(openIds));
  }

  // By the rows shown: a held one deleted or stopped quiets nothing.
  const isAnyShown = computed(() =>
    [...shownLists].some((list) => list().some((id) => ids.value.has(id))),
  );

  return { today, ids, isAnyShown, show, toggle };
}
