import { effectScope, watch, type Ref } from "vue";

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

/**
 * Makes a list's first load. An item saved or removed in `list` while the load
 * is out stays that way, whatever it answers.
 * It sees `list.value` replaced, not changed in place: a `push` goes unseen.
 */
export const createFirstLoad = <T extends { id: string }>(
  list: Ref<T[]>,
  load: () => Promise<T[]>,
) => {
  return async (): Promise<void> => {
    const written = new Set<string>();
    // Detached: the component that started a load may go before it ends.
    const watching = effectScope(true);
    watching.run(() => {
      watch(
        list,
        (after, before) => {
          const gone = before.filter((item) => !after.includes(item));
          const added = after.filter((item) => !before.includes(item));
          [...gone, ...added].forEach(({ id }) => written.add(id));
        },
        { flush: "sync" },
      );
    });
    const listed = await load().finally(() => watching.stop());

    const unwritten = listed.filter(({ id }) => !written.has(id));
    const kept = list.value.filter(({ id }) => written.has(id));
    list.value = [...unwritten, ...kept];
  };
};

/** Makes `load` share its run: a call while one is out gets that one. */
export const createSharedLoad = (load: () => Promise<void>) => {
  let running: Promise<void> | undefined;

  return (): Promise<void> => {
    running ??= load().finally(() => (running = undefined));

    return running;
  };
};
