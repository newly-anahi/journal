/** The message of a caught value: an `Error`'s own, else the value as text. */
export const messageOf = (e: unknown): string => {
  return e instanceof Error ? e.message : String(e);
};

/** Whether the server said the row a write was for is gone. */
export const isGone = (e: unknown): boolean => {
  return e instanceof Error && "status" in e && e.status === 404;
};
