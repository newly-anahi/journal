/** A queue per key: writes sharing a key run one at a time, in call order. */
export const createKeyedQueue = () => {
  // The last write queued for each key.
  const writes = new Map<string, Promise<unknown>>();

  return (key: string, write: () => Promise<void>): Promise<void> => {
    const previous = writes.get(key) ?? Promise.resolve();
    // A failed write was already reported to whoever made it.
    const next = previous.catch(() => undefined).then(write);
    writes.set(key, next);

    return next;
  };
};
