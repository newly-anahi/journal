// What is kept of the journal ahead of a screen, and dropping all of it.

// Counts the times everything was dropped.
let dropped = 0;
const clearers: Array<() => void> = [];

/** Has `clear` run each time the memory is dropped. */
export const onForget = (clear: () => void): void => {
  clearers.push(clear);
};

/** Drops all of it, on Lock or a lost session. What is being asked for never lands. */
export const forgetMemory = (): void => {
  dropped += 1;
  clearers.forEach((clear) => clear());
};

/** `ask`'s reply. Rejects when the memory was dropped while it was out. */
export const unlessForgotten = async <T>(ask: () => Promise<T>): Promise<T> => {
  const before = dropped;
  const reply = await ask();
  if (dropped !== before) {
    throw new Error("Journal is locked");
  }

  return reply;
};
