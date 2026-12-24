import { usePersistedRef } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, onScopeDispose, ref } from "vue";

import {
  dismissQuiet,
  isStoredQuietState,
  NEVER_OPENED,
  openOn,
  type QuietState,
} from "../quietReturn";

// Module-level singleton, kept on this device only.
const stored = usePersistedRef(
  "quiet-return",
  JSON.stringify(NEVER_OPENED),
  isStoredQuietState,
);

const state = computed(() => JSON.parse(stored.value) as QuietState);
// The day of the last open.
const today = ref(DateTime.now().toISODate());
const quiet = ref(false);
const done = computed(() => state.value.doneOn === today.value);

const store = (next: QuietState) => {
  stored.value = JSON.stringify(next);
};

const open = () => {
  today.value = DateTime.now().toISODate();

  const opened = openOn(state.value, today.value);
  store(opened.next);
  quiet.value = opened.quiet;
};

const openWhenVisible = () => {
  if (document.visibilityState === "visible") open();
};

/** Counts this as an open, and so every return to the page until the calling scope ends. */
function trackOpens() {
  open();

  // Android can keep the app alive for days.
  document.addEventListener("visibilitychange", openWhenVisible);
  onScopeDispose(() => {
    document.removeEventListener("visibilitychange", openWhenVisible);
  });
}

function finishStep() {
  store({ ...state.value, doneOn: today.value });
}

function endQuiet() {
  store(dismissQuiet(state.value));
  quiet.value = false;
}

export function useQuietReturn() {
  return { quiet, today, done, trackOpens, finishStep, endQuiet };
}
