/** A sorted copy by `name`. The server can't order encrypted names, so the client sorts. */
export const sortByName = <T extends { name: string }>(rows: T[]): T[] => {
  return [...rows].sort((a, b) => a.name.localeCompare(b.name));
};
