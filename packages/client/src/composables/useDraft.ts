import { computed, onScopeDispose } from "vue";

import type { Drafts } from "../drafts";

/**
 * One editor's hold on the draft of `key`. A draft an earlier editor left
 * unsaved goes out right away, and this one's goes out when its scope ends.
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

  return { error, schedule, flush };
}
