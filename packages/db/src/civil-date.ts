/** A `date` column's value as a `Date` at UTC midnight. */
export const fromCivilDate = (isoDate: string): Date => {
  return new Date(`${isoDate}T00:00:00Z`);
};

/** A UTC-midnight `Date` as `YYYY-MM-DD`. */
export const toCivilDate = (date: Date): string => {
  return date.toISOString().slice(0, 10);
};
