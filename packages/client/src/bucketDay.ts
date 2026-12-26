import type { BucketListItem } from "./api";

export const isDoneOn = (item: BucketListItem, date: string): boolean => {
  return item.completions.some((c) => c.done_date === date);
};

/** "Done 2 times before", from completions on other days, "" for none. */
export const doneBefore = (item: BucketListItem, date: string): string => {
  const count = item.completions.filter((c) => c.done_date !== date).length;
  if (count === 0) return "";

  return `Done ${count} ${count === 1 ? "time" : "times"} before`;
};
