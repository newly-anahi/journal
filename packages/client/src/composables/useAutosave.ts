import { onScopeDispose, watch } from "vue";

import { unreachable } from "../connection";

const AUTOSAVE_DELAY_MS = 800;

type Pending<T> = { value: T };

/**
 * Debounced, serialized saving of one thing's latest value.
 *
 * `schedule(value)` saves it after typing pauses. `save` runs one call at a
 * time, always with the newest value, and resolves to whether it succeeded.
 * A failed value stays pending until the next `flush` or `schedule`.
 * Pending work is flushed when the page is hidden or closed, when the server
 * becomes reachable again, and when the owning scope ends.
 */
export function useAutosave<T>(save: (value: T) => Promise<boolean>) {
  let pending: Pending<T> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let draining: Promise<void> | null = null;

  async function drain() {
    while (pending !== null) {
      const current: Pending<T> = pending;
      pending = null;

      const saved = await save(current.value);
      if (!saved && pending === null) {
        pending = current;
        return;
      }
    }
  }

  /** Saves the pending value now; resolves once nothing is pending or in flight. */
  function flush(): Promise<void> {
    clearTimeout(timer);
    draining ??= drain().finally(() => {
      draining = null;
    });
    return draining;
  }

  function schedule(value: T) {
    pending = { value };
    clearTimeout(timer);
    timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }

  /** Drops the pending value; a save already in flight still finishes. */
  function cancel() {
    clearTimeout(timer);
    pending = null;
  }

  function onVisibilityChange() {
    if (document.visibilityState === "hidden") flush();
  }

  watch(unreachable, (isUnreachable) => {
    if (!isUnreachable) flush();
  });

  // iOS can kill a backgrounded PWA without further events.
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVisibilityChange);

  onScopeDispose(() => {
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    flush();
  });

  return { schedule, flush, cancel };
}
