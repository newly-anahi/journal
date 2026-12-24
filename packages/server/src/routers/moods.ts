import { Hono } from "hono";

import {
  deleteMood,
  listMoods,
  moodDayParamSchema,
  setMood,
  setMoodSchema,
} from "../db/moods.js";
import { validate } from "../validators.js";

export const moodsRouter = new Hono()
  .get("/moods", async (c) => {
    const moods = await listMoods();
    return c.json(moods);
  })
  .put(
    "/moods/:date",
    validate("param", moodDayParamSchema),
    validate("json", setMoodSchema),
    async (c) => {
      const mood = await setMood(
        c.req.valid("param").date,
        c.req.valid("json"),
      );
      return c.json(mood);
    },
  )
  .delete("/moods/:date", validate("param", moodDayParamSchema), async (c) => {
    await deleteMood(c.req.valid("param").date);
    return c.body(null, 204);
  });
