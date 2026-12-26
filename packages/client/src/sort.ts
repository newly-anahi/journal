type Row = { id: string };

// Numbers in a name read as numbers: "Set 2" before "Set 10".
const compareNames = (a: string, b: string): number => {
  return a.localeCompare(b, undefined, { numeric: true });
};

/** A sorted copy by `name`, then id. The server can't order encrypted names. */
export const sortByName = <T extends Row & { name: string }>(
  rows: T[],
): T[] => {
  return [...rows].sort(
    (a, b) => compareNames(a.name, b.name) || a.id.localeCompare(b.id),
  );
};

/** A sorted copy: most days a week first, then by name, then id. */
export const sortHabits = <
  T extends Row & { text: string; times_per_week: number },
>(
  habits: T[],
): T[] => {
  return [...habits].sort(
    (a, b) =>
      b.times_per_week - a.times_per_week ||
      compareNames(a.text, b.text) ||
      a.id.localeCompare(b.id),
  );
};

type BucketRow = Row & {
  text: string;
  completions: Array<{ done_date: string }>;
};

// `YYYY-MM-DD` strings sort like the days they name.
const lastDone = (item: BucketRow, before: string): string | undefined => {
  return item.completions
    .map((c) => c.done_date)
    .filter((day) => day < before)
    .sort()
    .at(-1);
};

/**
 * A sorted copy: never done first, then the latest done first. Ties by name,
 * then id. A tick on `date` or later doesn't count, so ticking moves nothing.
 */
export const sortBucketItems = <T extends BucketRow>(
  items: T[],
  date: string,
): T[] => {
  return [...items].sort((a, b) => {
    const aDone = lastDone(a, date);
    const bDone = lastDone(b, date);
    if (aDone === bDone) {
      return compareNames(a.text, b.text) || a.id.localeCompare(b.id);
    }
    if (aDone === undefined) return -1;
    if (bDone === undefined) return 1;

    return bDone.localeCompare(aDone);
  });
};

/** A sorted copy: the last added first, then by id. */
export const sortNewestFirst = <T extends Row & { created_at: string }>(
  rows: T[],
): T[] => {
  return [...rows].sort(
    (a, b) =>
      b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
  );
};
