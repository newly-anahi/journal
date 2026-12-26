import {
  Delete,
  HabitCompletionTable,
  HabitTable,
  Insert,
  Op,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type {
  Habit,
  HabitCompletion,
  HabitWeek,
  SmartClient,
  Week,
} from "@journal/db";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import {
  calendarDate,
  calendarDateToDateTime,
  openWeekStart,
} from "../validators.js";
import { matchHabitWeek, openWeek } from "./weeks.js";

const timesPerWeek = z.number().int().min(1).max(7);

// `id` is the client's own, so a create can be sent again.
export const createHabitSchema = z.object({
  id: z.uuid().optional(),
  text: ciphertext,
  minimum: ciphertext.nullable().optional(),
  times_per_week: timesPerWeek,
  week_start: openWeekStart,
});

// Partial (PATCH): a field left out stays as it is, a null minimum clears it.
export const updateHabitSchema = z
  .object({
    text: ciphertext.optional(),
    minimum: ciphertext.nullable().optional(),
    times_per_week: timesPerWeek.optional(),
    active: z.boolean().optional(),
    week_start: openWeekStart.optional(),
  })
  .refine(
    (body) =>
      body.text !== undefined ||
      body.minimum !== undefined ||
      body.times_per_week !== undefined ||
      body.active !== undefined,
    "Must send at least one of text, minimum, times_per_week, active",
  )
  .refine(
    (body) =>
      body.week_start !== undefined ||
      (body.times_per_week === undefined && body.active === undefined),
    "times_per_week and active need week_start",
  );

export const habitDayParamSchema = z.object({
  id: z.uuid(),
  date: calendarDate,
});

type AskedWeek = Pick<HabitWeek.t, "habit_id" | "times_per_week"> &
  Pick<Week.t, "start_date">;

const toApiHabit = (
  row: Habit.t,
  completions: HabitCompletion.t[],
  weeks: AskedWeek[],
) => {
  const doneDates = completions.map((c) => c.done_date.toISODate());
  const asked = weeks.map((week) => ({
    start_date: week.start_date.toISODate(),
    times_per_week: week.times_per_week,
  }));

  return {
    id: row.id,
    text: row.text,
    minimum: row.minimum,
    times_per_week: row.times_per_week,
    active: row.active,
    done_dates: doneDates.sort(),
    weeks: asked,
  };
};

// Every habit's with a null id.
const ASKED_WEEKS = `
  SELECT habit_week.habit_id, habit_week.times_per_week, week.start_date
  FROM habit_week
  JOIN week ON week.id = habit_week.week_id
  WHERE $1::uuid IS NULL
    OR habit_week.habit_id = $1
  ORDER BY week.start_date
`;

const listAskedWeeks = async (
  client: SmartClient,
  habitId: string | null,
): Promise<AskedWeek[]> => {
  const found = await client.query<AskedWeek>(ASKED_WEEKS, [habitId]);
  return found.rows;
};

const byHabit = <T extends { habit_id: string }>(
  rows: T[],
): Map<string, T[]> => {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const ofHabit = grouped.get(row.habit_id) ?? [];
    ofHabit.push(row);
    grouped.set(row.habit_id, ofHabit);
  }

  return grouped;
};

// Fetches the tables whole and joins in JS: the data is small. Oldest habit first.
export const listHabits = async (): Promise<
  Array<ReturnType<typeof toApiHabit>>
> => {
  using client = await smartClient();
  const habits = await Select(...HabitTable.star)
    .from(HabitTable)
    .orderBy(HabitTable.c.created_at, "asc")
    .many(client);
  const completions = await Select(...HabitCompletionTable.star)
    .from(HabitCompletionTable)
    .many(client);
  const weeks = await listAskedWeeks(client, null);

  const completionsByHabit = byHabit(completions);
  const weeksByHabit = byHabit(weeks);

  return habits.map((habit) =>
    toApiHabit(
      habit,
      completionsByHabit.get(habit.id) ?? [],
      weeksByHabit.get(habit.id) ?? [],
    ),
  );
};

/**
 * Creates the habit, or replaces these fields on the one with its id.
 * The week is opened first, so the new habit is added to no missed one.
 */
export const createHabit = async (
  input: z.infer<typeof createHabitSchema>,
): Promise<ReturnType<typeof toApiHabit>> => {
  using client = await smartClient();

  return await client.tx(async (tx) => {
    await openWeek(tx, input.week_start);

    const id = input.id ?? randomUUID();
    const fields = {
      text: input.text,
      minimum: input.minimum ?? null,
      times_per_week: input.times_per_week,
    };
    const row = await Insert(HabitTable)
      .values({ id, ...fields })
      .onConflictDoUpdate([HabitTable.c.id], fields)
      .returning(...HabitTable.star)
      .one(tx);
    await matchHabitWeek(tx, input.week_start, row);

    // A create sent again can have ticks by now.
    const completions = await Select(...HabitCompletionTable.star)
      .from(HabitCompletionTable)
      .where(Op.eq(HabitCompletionTable.c.habit_id, row.id))
      .many(tx);
    const weeks = await listAskedWeeks(tx, row.id);
    return toApiHabit(row, completions, weeks);
  });
};

/** With `week_start`, a new `times_per_week` or `active` leaves missed weeks as the habit was before. */
export const updateHabit = async (
  id: string,
  input: z.infer<typeof updateHabitSchema>,
): Promise<ReturnType<typeof toApiHabit>> => {
  using client = await smartClient();

  return await client.tx(async (tx) => {
    const { week_start: weekStart } = input;
    const changesWeek =
      input.times_per_week !== undefined || input.active !== undefined;
    if (changesWeek && weekStart !== undefined) await openWeek(tx, weekStart);

    const row = await Update(HabitTable)
      .set({
        ...(input.text !== undefined ? { text: input.text } : {}),
        ...(input.minimum !== undefined ? { minimum: input.minimum } : {}),
        ...(input.times_per_week !== undefined
          ? { times_per_week: input.times_per_week }
          : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      })
      .where(Op.eq(HabitTable.c.id, id))
      .returning(...HabitTable.star)
      .opt(tx);
    if (row === undefined) throw new NotFound();

    if (changesWeek && weekStart !== undefined) {
      await matchHabitWeek(tx, weekStart, row);
    }

    const completions = await Select(...HabitCompletionTable.star)
      .from(HabitCompletionTable)
      .where(Op.eq(HabitCompletionTable.c.habit_id, id))
      .many(tx);
    const weeks = await listAskedWeeks(tx, id);

    return toApiHabit(row, completions, weeks);
  });
};

export const deleteHabit = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(HabitTable).where(Op.eq(HabitTable.c.id, id)).execute(client);
};

/** Marks the habit done on `date`; a day already marked stays as it is. A missing habit is a 404. */
export const markHabitDone = async (
  habitId: string,
  date: string,
): Promise<void> => {
  using client = await smartClient();

  await Insert(HabitCompletionTable)
    .values({ habit_id: habitId, done_date: calendarDateToDateTime(date) })
    .onConflictDoNothing([
      HabitCompletionTable.c.habit_id,
      HabitCompletionTable.c.done_date,
    ])
    .execute(client);
};

export const unmarkHabitDone = async (
  habitId: string,
  date: string,
): Promise<void> => {
  using client = await smartClient();
  const doneDate = calendarDateToDateTime(date);

  await Delete(HabitCompletionTable)
    .where(Op.eq(HabitCompletionTable.c.habit_id, habitId))
    .where(Op.eq(HabitCompletionTable.c.done_date, doneDate))
    .execute(client);
};
