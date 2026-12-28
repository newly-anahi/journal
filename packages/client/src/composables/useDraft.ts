import { computed, onScopeDispose, watch } from "vue";

import type { Drafts } from "../drafts";
import { useArrived } from "./usePage";

/**
 * One editor's hold on the draft of `key`. A draft an earlier editor left
 * unsaved goes out right away, and this one's goes out when its page is left or
 * its scope ends.
 */
export function useDraft<T>(drafts: Drafts<T>, key: string) {
  const error = computed(() => drafts.errorOf(key));

  function schedule(value: T) {
    drafts.schedule(key, value);
  }

  function flush() {
    return drafts.flush(key);
  }

  flush();
  onScopeDispose(flush);
  watch(useArrived(), (isHere) => {
    if (!isHere) flush();
  });

  return { error, schedule, flush };
}
