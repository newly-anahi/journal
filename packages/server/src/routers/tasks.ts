import { Hono } from "hono";

import {
  createTask,
  createTaskSchema,
  deleteTask,
  listTasks,
  updateTask,
  updateTaskSchema,
} from "../db/tasks.js";
import { idParamSchema, validate } from "../validators.js";

export const tasksRouter = new Hono()
  .get("/tasks", async (c) => {
    const tasks = await listTasks();
    return c.json(tasks);
  })
  .post("/tasks", validate("json", createTaskSchema), async (c) => {
    const task = await createTask(c.req.valid("json"));
    return c.json(task, 201);
  })
  .patch(
    "/tasks/:id",
    validate("param", idParamSchema),
    validate("json", updateTaskSchema),
    async (c) => {
      const task = await updateTask(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(task);
    },
  )
  .delete("/tasks/:id", validate("param", idParamSchema), async (c) => {
    await deleteTask(c.req.valid("param").id);
    return c.body(null, 204);
  });
