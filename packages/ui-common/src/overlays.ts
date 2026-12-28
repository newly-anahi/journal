// What's open on top of the screen, the last opened last.
type Overlay = { close: () => void };

const overlays: Overlay[] = [];
// What runs once the last one closes.
const waiting = new Set<() => void>();

const runWaiting = () => {
  // Another may have opened in the closed one's place.
  if (overlays.length > 0) return;

  const runs = [...waiting];
  waiting.clear();
  runs.forEach((run) => run());
};

/** Lists something open on top, until `remove`. */
export const addOverlay = (close: () => void) => {
  const overlay = { close };
  overlays.push(overlay);

  return {
    isTop: () => overlays.at(-1) === overlay,
    remove: () => {
      const index = overlays.indexOf(overlay);
      if (index !== -1) overlays.splice(index, 1);
      if (overlays.length === 0) queueMicrotask(runWaiting);
    },
  };
};

/** Whether anything is open on top. */
export const hasOverlay = (): boolean => {
  return overlays.length > 0;
};

/** Calls `run` once nothing is open on top: now, or after the last closes. */
export const whenClear = (run: () => void): void => {
  if (hasOverlay()) waiting.add(run);
  else run();
};

/** Closes what was opened last, and says whether anything was open. */
export const closeTop = (): boolean => {
  const top = overlays.at(-1);
  top?.close();

  return top !== undefined;
};
