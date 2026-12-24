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
import type { Habit, HabitCompletion } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

const timesPerWeek = z.number().int().min(1).max(7);

export const createHabitSchema = z.object({
  text: ciphertext,
  minimum: ciphertext.nullable().optional(),
  times_per_week: timesPerWeek,
});

// Partial (PATCH): a field left out stays as it is, a null minimum clears it.
export const updateHabitSchema = z
  .object({
    text: ciphertext.optional(),
    minimum: ciphertext.nullable().optional(),
    times_per_week: timesPerWeek.optional(),
  })
  .refine(
    (body) =>
      body.text !== undefined ||
      body.minimum !== undefined ||
      body.times_per_week !== undefined,
    "Must send at least one of text, minimum, times_per_week",
  );

export const habitDayParamSchema = z.object({
  id: z.uuid(),
  date: calendarDate,
});

const toApiHabit = (row: Habit.t, completions: HabitCompletion.t[]) => {
  const doneDates = completions.map((c) => c.done_date.toISODate());

  return {
    id: row.id,
    text: row.text,
    minimum: row.minimum,
    times_per_week: row.times_per_week,
    done_dates: doneDates.sort(),
  };
};

// Fetches both tables whole and joins in JS: the data is small. Oldest habit first.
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

  const completionsByHabit = new Map<string, HabitCompletion.t[]>();
  for (const row of completions) {
    const ofHabit = completionsByHabit.get(row.habit_id) ?? [];
    ofHabit.push(row);
    completionsByHabit.set(row.habit_id, ofHabit);
  }

  return habits.map((habit) =>
    toApiHabit(habit, completionsByHabit.get(habit.id) ?? []),
  );
};

export const createHabit = async (
  input: z.infer<typeof createHabitSchema>,
): Promise<ReturnType<typeof toApiHabit>> => {
  using client = await smartClient();
  const row = await Insert(HabitTable)
    .values({
      text: input.text,
      minimum: input.minimum ?? null,
      times_per_week: input.times_per_week,
    })
    .returning(...HabitTable.star)
    .one(client);

  return toApiHabit(row, []);
};

export const updateHabit = async (
  id: string,
  input: z.infer<typeof updateHabitSchema>,
): Promise<ReturnType<typeof toApiHabit>> => {
  using client = await smartClient();
  const row = await Update(HabitTable)
    .set({
      ...(input.text !== undefined ? { text: input.text } : {}),
      ...(input.minimum !== undefined ? { minimum: input.minimum } : {}),
      ...(input.times_per_week !== undefined
        ? { times_per_week: input.times_per_week }
        : {}),
    })
    .where(Op.eq(HabitTable.c.id, id))
    .returning(...HabitTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  const completions = await Select(...HabitCompletionTable.star)
    .from(HabitCompletionTable)
    .where(Op.eq(HabitCompletionTable.c.habit_id, id))
    .many(client);

  return toApiHabit(row, completions);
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
