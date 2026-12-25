/** A set's texts are one line each: a pasted line break becomes a space. */
export const oneLine = (text: string): string => {
  return text.replace(/[\r\n]+/g, " ");
};

/**
 * What to save again for a box left with `typed`: the text it had when tapped,
 * if it is now blank and something else was saved or waits to be. Else
 * undefined: a blank is never sent.
 */
export const textToRestore = (box: {
  typed: string;
  atTap: string;
  /** The text waiting to be saved, else the stored one. */
  current: string;
}): string | undefined => {
  const { typed, atTap, current } = box;
  if (typed.trim() !== "" || atTap.trim() === "") return undefined;

  return current === atTap ? undefined : atTap;
};
