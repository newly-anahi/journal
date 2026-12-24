import { Insert, Select, smartClient, WeekNoteTable } from "@journal/db";
import type { WeekNote } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { calendarDateToDateTime, weekStartDate } from "../validators.js";

export const setWeekNoteSchema = z.object({
  text: ciphertext,
});

export const weekNoteParamSchema = z.object({
  week_start: weekStartDate,
});

const toApiWeekNote = (row: WeekNote.t) => ({
  week_start: row.week_start.toISODate(),
  text: row.text,
});

export const listWeekNotes = async (): Promise<
  Array<ReturnType<typeof toApiWeekNote>>
> => {
  using client = await smartClient();
  const rows = await Select(...WeekNoteTable.star)
    .from(WeekNoteTable)
    .many(client);

  return rows.map(toApiWeekNote);
};

/** Creates the week's note, or replaces the one it has. */
export const setWeekNote = async (
  weekStart: string,
  input: z.infer<typeof setWeekNoteSchema>,
): Promise<ReturnType<typeof toApiWeekNote>> => {
  using client = await smartClient();
  const row = await Insert(WeekNoteTable)
    .values({
      week_start: calendarDateToDateTime(weekStart),
      text: input.text,
    })
    .onConflictDoUpdate([WeekNoteTable.c.week_start], { text: input.text })
    .returning(...WeekNoteTable.star)
    .one(client);

  return toApiWeekNote(row);
};
