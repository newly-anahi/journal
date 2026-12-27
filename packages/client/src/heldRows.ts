// The todos and habits held on a day, as this phone keeps them: ids only.

type Stored = { day: string; ids: string[] };

const isStored = (value: unknown): value is Stored => {
  if (typeof value !== "object" || value === null) return false;
  if (!("day" in value) || !("ids" in value)) return false;

  const { day, ids } = value;
  if (typeof day !== "string" || !Array.isArray(ids)) return false;

  return ids.every((id) => typeof id === "string");
};

/** The ids held on `day`: none from another day's value, or a broken one. */
export const readHeld = (value: string | null, day: string): string[] => {
  if (value === null) return [];

  try {
    const stored: unknown = JSON.parse(value);
    return isStored(stored) && stored.day === day ? stored.ids : [];
  } catch {
    return [];
  }
};

/** What to keep for `ids` held on `day`. */
export const storedHeld = (day: string, ids: string[]): string => {
  return JSON.stringify({ day, ids } satisfies Stored);
};

/** With `id` taken out if it's there, else added. */
export const toggled = (ids: string[], id: string): string[] => {
  return ids.includes(id) ? ids.filter((held) => held !== id) : [...ids, id];
};
