import { Hono } from "hono";

import {
  createHabit,
  createHabitSchema,
  deleteHabit,
  habitDayParamSchema,
  listHabits,
  markHabitDone,
  unmarkHabitDone,
  updateHabit,
  updateHabitSchema,
} from "../db/habits.js";
import { idParamSchema, validate } from "../validators.js";

export const habitsRouter = new Hono()
  .get("/habits", async (c) => {
    const habits = await listHabits();
    return c.json(habits);
  })
  .post("/habits", validate("json", createHabitSchema), async (c) => {
    const habit = await createHabit(c.req.valid("json"));
    return c.json(habit, 201);
  })
  .patch(
    "/habits/:id",
    validate("param", idParamSchema),
    validate("json", updateHabitSchema),
    async (c) => {
      const habit = await updateHabit(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(habit);
    },
  )
  .delete("/habits/:id", validate("param", idParamSchema), async (c) => {
    await deleteHabit(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .put(
    "/habits/:id/completions/:date",
    validate("param", habitDayParamSchema),
    async (c) => {
      const { id, date } = c.req.valid("param");
      await markHabitDone(id, date);
      return c.body(null, 204);
    },
  )
  .delete(
    "/habits/:id/completions/:date",
    validate("param", habitDayParamSchema),
    async (c) => {
      const { id, date } = c.req.valid("param");
      await unmarkHabitDone(id, date);
      return c.body(null, 204);
    },
  );
