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

  return { error, attempt };
}
