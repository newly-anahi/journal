import { ref } from "vue";

import { messageOf } from "../errors";

/** A load's failure, kept until a load works and never an action's. */
export function useLoad() {
  const error = ref<string | null>(null);

  /** Runs the load. Never rejects: see `error`. */
  async function load(run: () => Promise<unknown>) {
    try {
      await run();
      error.value = null;
    } catch (e) {
      error.value = messageOf(e);
    }
  }

  return { error, load };
}
