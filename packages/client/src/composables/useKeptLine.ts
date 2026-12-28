import { computed, ref, watchEffect } from "vue";

import { onForget } from "../memory";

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
 * there, it stays for the visit.
 */
export function useKeptLine(
  date: string,
  said: () => Said | null,
  screen: { isShown: () => boolean; hasFailed: () => boolean },
) {
  const isThere = ref(false);
  let decidedVisit: number | null = null;
  let hasOpened = false;

  watchEffect(() => {
    if (decidedVisit !== visit.value) {
      decidedVisit = visit.value;
      hasOpened = false;
      isThere.value = thereOn === date;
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
