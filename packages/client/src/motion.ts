/** Whether the device asks for less motion. */
export const isMotionReduced = (): boolean => {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};
