/**
 * The weekdays picked while a finger dragged from place `first` of `row` is at
 * place `over`: `before`, with those from one to the other set to what the
 * first day became, on if it was off. Sorted.
 */
export const draggedDays = (
  before: number[],
  row: number[],
  first: number,
  over: number,
): number[] => {
  const [from, to] = [first, over].sort((a, b) => a - b);
  const covered = row.slice(from, to! + 1);
  const others = before.filter((day) => !covered.includes(day));
  if (before.includes(row[first]!)) return others;

  return [...others, ...covered].sort((a, b) => a - b);
};
