import { watch, type Ref } from "vue";

const TRIES = 3;

/**
 * Makes a function that puts a fresh answer from `load` in `list`. A list that
 * keeps changing during the load stays as it is, and so does one whose load
 * fails, which rejects.
 */
export const createReload = <T>(list: Ref<T>, load: () => Promise<T>) => {
  return async (): Promise<void> => {
    for (let tries = 0; tries < TRIES; tries++) {
      let changed = false;
      const stopWatching = watch(
        list,
        () => {
          changed = true;
        },
        { deep: true, flush: "sync" },
      );
      const fresh = await load().finally(stopWatching);

      // An answer may be older than a change made while it was on its way.
      if (!changed) {
        list.value = fresh;
        return;
      }
    }
  };
};
