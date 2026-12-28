import { computed, ref, watchEffect } from "vue";

import { onForget } from "../memory";
import { useArrived } from "./usePage";

/** What Today's calendar line says, `at` after a next thing's title. */
export type Said = { text: string; at?: string };

// Counts up as a new visit begins.
const visit = ref(0);
// The day whose line has been there this visit.
let thereOn: string | null = null;

export function startVisit() {
  thereOn = null;
  visit.value += 1;
}
onForget(startVisit);

/**
 * The line for `date`: what `said` gives, null for nothing left. It's there if
 * it had something as the screen first showed, or later for a failure. Once
 * there, it stays for the visit. A page standing by settles nothing of it.
 */
export function useKeptLine(
  date: string,
  said: () => Said | null,
  screen: { isShown: () => boolean; hasFailed: () => boolean },
) {
  const arrived = useArrived();
  const isThere = ref(false);
  let decidedVisit: number | null = null;
  let hasOpened = false;

  watchEffect(() => {
    if (decidedVisit !== visit.value) {
      decidedVisit = visit.value;
      hasOpened = false;
      isThere.value = thereOn === date;
    }
    // It shows what arriving would, and keeps none of it.
    if (!arrived.value) {
      hasOpened = false;
      const comes = screen.isShown() && said() !== null;
      isThere.value = thereOn === date || comes;
      return;
    }
    if (!screen.isShown()) return;

    const comes = said() !== null && (!hasOpened || screen.hasFailed());
    hasOpened = true;
    if (!comes) return;

    isThere.value = true;
    thereOn = date;
  });

  return computed((): Said | null => {
    if (!isThere.value) return null;

    return said() ?? { text: "Nothing more today" };
  });
}
