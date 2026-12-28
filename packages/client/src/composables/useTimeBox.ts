import { ref } from "vue";

import type { TimeBox } from "../timeBox";

// Module-level singleton: the calendar draws it, and Android's Back drops it.
const box = ref<TimeBox | null>(null);

/** The box dragged out on the calendar's columns, null with none. */
export function useTimeBox() {
  /** Takes it away, and says whether there was one. */
  const dropBox = (): boolean => {
    const had = box.value !== null;
    box.value = null;

    return had;
  };

  return { box, dropBox };
}
