import { formatDisplayDate } from "./dates";

type Page = { name: string; entry_date: string };

/**
 * The fields to save for a page given a typed name and a picked day. A blank
 * name keeps the old one, and one that is the old day's date follows the day.
 */
export const pageChange = (
  page: Page,
  typed: string,
  day: string,
): Partial<Page> => {
  const trimmed = typed.trim();
  let name = trimmed === "" ? page.name : trimmed;

  const isMoving = day !== page.entry_date;
  if (isMoving && name === formatDisplayDate(page.entry_date)) {
    name = formatDisplayDate(day);
  }

  return {
    ...(name !== page.name && { name }),
    ...(isMoving && { entry_date: day }),
  };
};

/** Whether the page holds every field that was sent. */
export const hasChange = (
  page: Page | undefined,
  change: Partial<Page>,
): boolean => {
  if (page === undefined) return false;

  const hasName = change.name === undefined || page.name === change.name;
  const hasDay =
    change.entry_date === undefined || page.entry_date === change.entry_date;

  return hasName && hasDay;
};
