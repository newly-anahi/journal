import { DateTime } from "luxon";

type Dated = { id: string; created_at: string };

// The day it was added, on the device's calendar.
const addedOn = (lesson: Dated): string => {
  return DateTime.fromISO(lesson.created_at).toISODate()!;
};

const nextDay = (date: string): string => {
  return DateTime.fromISO(date).plus({ days: 1 }).toISODate()!;
};

/**
 * The lesson `date` shows, none before the first one's day. Each day takes the
 * one shown longest ago, never shown first, ties by id.
 */
export const lessonOf = <T extends Dated>(
  date: string,
  lessons: T[],
): T | undefined => {
  const added = lessons
    .map((lesson) => ({ lesson, on: addedOn(lesson) }))
    .sort((a, b) => a.lesson.id.localeCompare(b.lesson.id));
  const days = added.map((row) => row.on).sort();
  const first = days.at(0);
  if (first === undefined) return undefined;

  const lastShown = new Map<string, string>();
  // "" sorts before every day: never shown comes first.
  const since = (id: string): string => lastShown.get(id) ?? "";
  let shown: T | undefined;
  for (let day = first; day <= date; day = nextDay(day)) {
    // It counts from the day after, except those added on the very first day.
    const counted = added.filter((row) => row.on < day || row.on === first);

    const next = counted.reduce((oldest, row) =>
      since(row.lesson.id) < since(oldest.lesson.id) ? row : oldest,
    );
    shown = next.lesson;
    lastShown.set(shown.id, day);
  }

  return shown;
};
