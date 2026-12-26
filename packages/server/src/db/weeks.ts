import { Insert, Select, smartClient, WeekTable } from "@journal/db";
import type { SmartClient, Week } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import {
  calendarDateToDateTime,
  openWeekStart,
  weekStartDate,
} from "../validators.js";

export const openWeekParamSchema = z.object({
  start_date: openWeekStart,
});

export const weekParamSchema = z.object({
  start_date: weekStartDate,
});

export const setWeekNoteSchema = z.object({
  note: ciphertext,
});

const toApiWeek = (row: Week.t) => ({
  start_date: row.start_date.toISODate(),
  note: row.note,
});

// ============= Opening =============

const LATEST_HABIT_WEEK = `
  SELECT MAX(week.start_date) AS latest
  FROM week
  JOIN habit_week ON habit_week.week_id = week.id
`;

const INSERT_WEEKS = `
  INSERT INTO week (start_date)
  SELECT day::date
  FROM generate_series($1::date, $2::date, interval '7 days') AS day
  ON CONFLICT (start_date) DO NOTHING
`;

const INSERT_ACTIVE_HABITS = `
  INSERT INTO habit_week (week_id, habit_id, times_per_week)
  SELECT week.id, habit.id, habit.times_per_week
  FROM week
  CROSS JOIN habit
  WHERE week.start_date BETWEEN $1::date AND $2::date
    AND habit.active
  ON CONFLICT (week_id, habit_id) DO NOTHING
`;

/**
 * Gives the week of Sunday `start` a row per active habit, and every week missed
 * since the latest one with habits too. A week before that one is left as it is,
 * and so is every row there already. Run it in a transaction.
 */
export const openWeek = async (
  client: SmartClient,
  start: string,
): Promise<void> => {
  const found = await client.query<{ latest: Week.t["start_date"] | null }>(
    LATEST_HABIT_WEEK,
  );
  const latest = found.rows.at(0)?.latest ?? null;
  const latestStart = latest?.toISODate() ?? null;
  if (latestStart !== null && start < latestStart) return;

  // With no week of habits yet, none was missed.
  const first =
    latest !== null && latestStart !== start
      ? latest.plus({ weeks: 1 }).toISODate()
      : start;
  await client.query(INSERT_WEEKS, [first, start]);
  await client.query(INSERT_ACTIVE_HABITS, [first, start]);
};

export const openCurrentWeek = async (start: string): Promise<void> => {
  using client = await smartClient();
  await client.tx((tx) => openWeek(tx, start));
};

// ============= A habit's week =============

const PUT_HABIT_WEEK = `
  INSERT INTO habit_week (week_id, habit_id, times_per_week)
  SELECT week.id, $2::uuid, $3::integer
  FROM week
  WHERE week.start_date = $1::date
  ON CONFLICT (week_id, habit_id) DO UPDATE
  SET times_per_week = EXCLUDED.times_per_week
`;

const DELETE_HABIT_WEEK = `
  DELETE FROM habit_week
  USING week
  WHERE habit_week.week_id = week.id
    AND week.start_date = $1::date
    AND habit_week.habit_id = $2::uuid
    AND habit_week.times_per_week > (
      SELECT count(*) FROM habit_completion
      WHERE habit_id = $2::uuid
        AND done_date BETWEEN $1::date AND $1::date + 6
    )
`;

/** Makes the week of Sunday `start` ask for the habit as it now is. */
export const matchHabitWeek = async (
  client: SmartClient,
  start: string,
  habit: { id: string; active: boolean; times_per_week: number },
): Promise<void> => {
  // A stopped habit leaves a week only while its number isn't reached.
  if (!habit.active) {
    await client.query(DELETE_HABIT_WEEK, [start, habit.id]);
    return;
  }

  // A week before the first with habits may have no row yet.
  await client.query(INSERT_WEEKS, [start, start]);
  await client.query(PUT_HABIT_WEEK, [start, habit.id, habit.times_per_week]);
};

// ============= Notes =============

export const listWeeks = async (): Promise<
  Array<ReturnType<typeof toApiWeek>>
> => {
  using client = await smartClient();
  const rows = await Select(...WeekTable.star)
    .from(WeekTable)
    .orderBy(WeekTable.c.start_date, "asc")
    .many(client);

  return rows.map(toApiWeek);
};

/** Sets or replaces the week's note, making the week if needed, with no habits. */
export const setWeekNote = async (
  start: string,
  input: z.infer<typeof setWeekNoteSchema>,
): Promise<ReturnType<typeof toApiWeek>> => {
  using client = await smartClient();
  const row = await Insert(WeekTable)
    .values({ start_date: calendarDateToDateTime(start), note: input.note })
    .onConflictDoUpdate([WeekTable.c.start_date], { note: input.note })
    .returning(...WeekTable.star)
    .one(client);

  return toApiWeek(row);
};
