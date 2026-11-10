/** The message of a caught value: an `Error`'s own, else the value as text. */
export const messageOf = (e: unknown): string => {
  return e instanceof Error ? e.message : String(e);
};
