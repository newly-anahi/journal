import { shallowReactive, watch } from "vue";

import { unreachable } from "./connection";
import { messageOf } from "./errors";
import { createKeyedQueue } from "./keyedQueue";

const AUTOSAVE_DELAY_MS = 800;

// One per `createDrafts`.
const stores: Array<{
  flushAll: () => Promise<unknown>;
  hasUnsaved: () => boolean;
}> = [];

/**
 * Typed values the server doesn't have yet, one per key, in memory only.
 *
 * `schedule` keeps a value and saves it after typing pauses. It stays, whatever
 * happens to its editor, until `save` succeeds or `discard` drops it. Saves of
 * one key run one at a time, each with the newest value. A failed one goes out
 * again on the next `schedule`, `flush` or `flushDrafts`, or once the server is
 * reachable again.
 */
export const createDrafts = <T>(
  save: (key: string, value: T) => Promise<unknown>,
) => {
  const values = shallowReactive(new Map<string, T>());
  const errors = shallowReactive(new Map<string, string>());
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const inOrder = createKeyedQueue();

  /** Saves the key's value now, if it has one. Never rejects: see `errorOf`. */
  const flush = (key: string): Promise<void> => {
    clearTimeout(timers.get(key));

    return inOrder(key, async () => {
      // Read when the write runs, so one queued late never sends old text.
      const value = values.get(key);
      if (value === undefined) return;

      errors.delete(key);
      try {
        await save(key, value);
        if (values.get(key) === value) values.delete(key);
      } catch (e) {
        // Discarded meanwhile: nothing left to save.
        if (values.has(key)) errors.set(key, messageOf(e));
      }
    });
  };

  const schedule = (key: string, value: T): void => {
    values.set(key, value);

    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => flush(key), AUTOSAVE_DELAY_MS),
    );
  };

  /** For a deleted row. A save already in flight still finishes. */
  const discard = (key: string): void => {
    clearTimeout(timers.get(key));
    values.delete(key);
    errors.delete(key);
  };

  stores.push({
    flushAll: () => {
      const keys = [...values.keys()];
      return Promise.all(keys.map((key) => flush(key)));
    },
    hasUnsaved: () => values.size > 0,
  });

  return {
    /** The unsaved value, `undefined` once the server has it. */
    get: (key: string): T | undefined => values.get(key),
    /** The keys with an unsaved value. */
    keys: (): string[] => [...values.keys()],
    /** Why the last save failed, `null` when it didn't. */
    errorOf: (key: string): string | null => errors.get(key) ?? null,
    schedule,
    flush,
    discard,
  };
};

export type Drafts<T> = ReturnType<typeof createDrafts<T>>;

/** Saves every unsaved value now; resolves once each was tried. Never rejects. */
export const flushDrafts = async (): Promise<void> => {
  await Promise.all(stores.map((store) => store.flushAll()));
};

/** Whether any typed value is still missing from the server. */
export const hasUnsavedDrafts = (): boolean => {
  return stores.some((store) => store.hasUnsaved());
};

watch(unreachable, (isUnreachable) => {
  if (!isUnreachable) flushDrafts();
});
