import { Hono } from "hono";

import {
  createLesson,
  createLessonSchema,
  deleteLesson,
  listLessons,
  updateLesson,
  updateLessonSchema,
} from "../db/lessons.js";
import { idParamSchema, validate } from "../validators.js";

export const lessonsRouter = new Hono()
  .get("/lessons", async (c) => {
    const lessons = await listLessons();
    return c.json(lessons);
  })
  .post("/lessons", validate("json", createLessonSchema), async (c) => {
    const lesson = await createLesson(c.req.valid("json"));
    return c.json(lesson, 201);
  })
  .patch(
    "/lessons/:id",
    validate("param", idParamSchema),
    validate("json", updateLessonSchema),
    async (c) => {
      const lesson = await updateLesson(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(lesson);
    },
  )
  .delete("/lessons/:id", validate("param", idParamSchema), async (c) => {
    await deleteLesson(c.req.valid("param").id);
    return c.body(null, 204);
  });
