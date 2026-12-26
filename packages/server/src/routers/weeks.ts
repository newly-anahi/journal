import { Hono } from "hono";

import {
  listWeeks,
  openCurrentWeek,
  openWeekParamSchema,
  setWeekNote,
  setWeekNoteSchema,
  weekParamSchema,
} from "../db/weeks.js";
import { validate } from "../validators.js";

export const weeksRouter = new Hono()
  .get("/weeks", async (c) => {
    const weeks = await listWeeks();
    return c.json(weeks);
  })
  .put(
    "/weeks/:start_date",
    validate("param", openWeekParamSchema),
    async (c) => {
      await openCurrentWeek(c.req.valid("param").start_date);
      return c.body(null, 204);
    },
  )
  .put(
    "/weeks/:start_date/note",
    validate("param", weekParamSchema),
    validate("json", setWeekNoteSchema),
    async (c) => {
      const week = await setWeekNote(
        c.req.valid("param").start_date,
        c.req.valid("json"),
      );
      return c.json(week);
    },
  );
