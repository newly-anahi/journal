import { shallowReactive, watch } from "vue";

import { unreachable } from "./connection";
import { messageOf } from "./errors";
import { createKeyedQueue } from "./keyedQueue";

const AUTOSAVE_DELAY_MS = 800;

/** What waits for the server: typed words, or ticks and other changes. */
export type UnsavedKind = "text" | "changes";

type Store = {
  kind: UnsavedKind;
  hasUnsaved: () => boolean;
  hasFailed: () => boolean;
  /** Sends again what failed. */
  retry: () => void;
  /** Sends what waits, where that needs no tap. */
  flushAll?: () => Promise<unknown>;
};

// One per `createDrafts`, and per holder of something unsaved outside one.
const stores = shallowReactive<Store[]>([]);

/** Counts something kept outside a draft store among the unsaved. */
export const trackUnsaved = (store: Store): void => {
  stores.push(store);
};

type Box = { text: string; saving: boolean; failed: boolean };

/** Counts the text of boxes a button sends, each with how to send it. */
export const trackBoxes = (
  boxes: () => Array<{ box: Box; send: () => unknown }>,
): void => {
  const waiting = () => boxes().filter(({ box }) => box.text.trim() !== "");
  const failed = () => waiting().filter(({ box }) => box.failed && !box.saving);

  trackUnsaved({
    kind: "text",
    hasUnsaved: () => waiting().length > 0,
    hasFailed: () => failed().length > 0,
    retry: () => failed().forEach(({ send }) => send()),
  });
};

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
  kind: UnsavedKind = "text",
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

  trackUnsaved({
    kind,
    hasUnsaved: () => values.size > 0,
    hasFailed: () => errors.size > 0,
    retry: () => [...errors.keys()].forEach((key) => flush(key)),
    flushAll: () => {
      const keys = [...values.keys()];
      return Promise.all(keys.map((key) => flush(key)));
    },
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

/** A tick as made, its failed one as not made. */
export const shownTick = (
  ticks: Drafts<boolean>,
  key: string,
  stored: boolean,
): boolean => {
  return ticks.errorOf(key) !== null ? stored : (ticks.get(key) ?? stored);
};

/** Saves every unsaved value now; resolves once each was tried. Never rejects. */
export const flushDrafts = async (): Promise<void> => {
  await Promise.all(stores.map((store) => store.flushAll?.()));
};

const ofKind = (kind: UnsavedKind | undefined): Store[] => {
  return stores.filter((store) => kind === undefined || store.kind === kind);
};

/** Whether anything typed or changed is still missing from the server. */
export const hasUnsavedDrafts = (kind?: UnsavedKind): boolean => {
  return ofKind(kind).some((store) => store.hasUnsaved());
};

/** Whether sending any of it failed. */
export const hasFailedDrafts = (kind: UnsavedKind): boolean => {
  return ofKind(kind).some((store) => store.hasFailed());
};

export const retryFailedDrafts = (): void => {
  stores.forEach((store) => store.retry());
};

watch(unreachable, (isUnreachable) => {
  if (!isUnreachable) flushDrafts();
});
