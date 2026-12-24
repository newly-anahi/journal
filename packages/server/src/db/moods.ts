import {
  Delete,
  Insert,
  MoodTable,
  Op,
  Select,
  smartClient,
} from "@journal/db";
import type { Mood } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

export const setMoodSchema = z.object({
  value: ciphertext,
});

export const moodDayParamSchema = z.object({
  date: calendarDate,
});

const toApiMood = (row: Mood.t) => ({
  mood_date: row.mood_date.toISODate(),
  value: row.value,
});

export const listMoods = async (): Promise<
  Array<ReturnType<typeof toApiMood>>
> => {
  using client = await smartClient();
  const rows = await Select(...MoodTable.star)
    .from(MoodTable)
    .many(client);

  return rows.map(toApiMood);
};

/** Creates the day's mood, or replaces the one it has. */
export const setMood = async (
  date: string,
  input: z.infer<typeof setMoodSchema>,
): Promise<ReturnType<typeof toApiMood>> => {
  using client = await smartClient();
  const row = await Insert(MoodTable)
    .values({ mood_date: calendarDateToDateTime(date), value: input.value })
    .onConflictDoUpdate([MoodTable.c.mood_date], { value: input.value })
    .returning(...MoodTable.star)
    .one(client);

  return toApiMood(row);
};

export const deleteMood = async (date: string): Promise<void> => {
  using client = await smartClient();
  const moodDate = calendarDateToDateTime(date);

  await Delete(MoodTable)
    .where(Op.eq(MoodTable.c.mood_date, moodDate))
    .execute(client);
};
