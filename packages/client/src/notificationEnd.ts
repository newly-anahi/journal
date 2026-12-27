// A notification's end time, kept as a length. An end before the start is the
// next day's. Times are "HH:mm", "" for no end.

const DAY_MINUTES = 24 * 60;

const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);

  return hours! * 60 + minutes!;
};

/** The length from `time` to `end`: null with no end, 0 when they're equal. */
export const lengthBetween = (time: string, end: string): number | null => {
  if (end === "") return null;

  return (toMinutes(end) - toMinutes(time) + DAY_MINUTES) % DAY_MINUTES;
};

/** The time `minutes` after `time`, "" for no length. */
export const endAfter = (time: string, minutes: number | null): string => {
  if (minutes === null) return "";

  const total = (toMinutes(time) + minutes) % DAY_MINUTES;
  const hours = String(Math.floor(total / 60)).padStart(2, "0");
  const rest = String(total % 60).padStart(2, "0");

  return `${hours}:${rest}`;
};

/** The end of the same length once the start moves. */
export const movedEnd = (end: string, from: string, to: string): string => {
  return endAfter(to, lengthBetween(from, end));
};
