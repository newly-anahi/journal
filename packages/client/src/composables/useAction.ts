import { ref } from "vue";

import { messageOf } from "../errors";

/** An `error` ref for the Alert, plus `attempt`, which runs an action, clears the old error first, and records a failure instead of throwing. */
export function useAction() {
  const error = ref<string | null>(null);

  /** Resolves to whether the action succeeded. */
  async function attempt(action: () => Promise<unknown>): Promise<boolean> {
    error.value = null;

    try {
      await action();
      return true;
    } catch (e) {
      error.value = messageOf(e);
      return false;
    }
  }

  // Keys of the actions still running, so a second tap on the same row waits.
  const running = new Set<string>();

  /** Like `attempt`, but does nothing (resolves `false`) while an action with the same key is still running. */
  async function attemptOnce(
    key: string,
    action: () => Promise<unknown>,
  ): Promise<boolean> {
    if (running.has(key)) return false;

    running.add(key);
    try {
      return await attempt(action);
    } finally {
      running.delete(key);
    }
  }

  return { error, attempt, attemptOnce };
}
