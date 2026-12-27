import type { BucketListItem } from "./api";

export const isDoneOn = (item: BucketListItem, date: string): boolean => {
  return item.completions.some((c) => c.done_date === date);
};

/**
 * The items a day shows: those ticked on `date`, the server having it or
 * `isTicking`, and the `kept` ones.
 */
export const dayBucketItems = (
  items: BucketListItem[],
  date: string,
  isTicking: (id: string) => boolean,
  kept: ReadonlySet<string>,
): BucketListItem[] => {
  return items.filter(
    (item) => isTicking(item.id) || isDoneOn(item, date) || kept.has(item.id),
  );
};

/** "Done 2 times before", from completions on earlier days, "" for none. */
export const doneBefore = (item: BucketListItem, date: string): string => {
  const count = item.completions.filter((c) => c.done_date < date).length;
  if (count === 0) return "";

  return `Done ${count} ${count === 1 ? "time" : "times"} before`;
};
