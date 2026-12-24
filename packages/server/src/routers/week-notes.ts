import { Hono } from "hono";

import {
  listWeekNotes,
  setWeekNote,
  setWeekNoteSchema,
  weekNoteParamSchema,
} from "../db/week-notes.js";
import { validate } from "../validators.js";

export const weekNotesRouter = new Hono()
  .get("/week-notes", async (c) => {
    const weekNotes = await listWeekNotes();
    return c.json(weekNotes);
  })
  .put(
    "/week-notes/:week_start",
    validate("param", weekNoteParamSchema),
    validate("json", setWeekNoteSchema),
    async (c) => {
      const weekNote = await setWeekNote(
        c.req.valid("param").week_start,
        c.req.valid("json"),
      );
      return c.json(weekNote);
    },
  );
