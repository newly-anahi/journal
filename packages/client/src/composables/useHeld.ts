import { ref } from "vue";

import { readHeld, storedHeld, toggled } from "../heldRows";

const STORAGE_KEY = "held-rows";

// Module-level: every row shares it.
const stored = ref(localStorage.getItem(STORAGE_KEY));

/** The ids held on `date`. */
export const heldOn = (date: string): string[] => {
  return readHeld(stored.value, date);
};

/** Holds `id` on `date`, or lets go of it. Drops another day's holds. */
export const toggleHold = (id: string, date: string): void => {
  const next = storedHeld(date, toggled(heldOn(date), id));

  localStorage.setItem(STORAGE_KEY, next);
  stored.value = next;
};

/** Ends the hold on `id`, if it's held on `date`. */
export const endHold = (id: string, date: string): void => {
  if (heldOn(date).includes(id)) toggleHold(id, date);
};
