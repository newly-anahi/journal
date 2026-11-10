import { Hono } from "hono";

import {
  createPrompt,
  createPromptSchema,
  deletePrompt,
  listPrompts,
} from "../db/prompts.js";
import { idParamSchema, validate } from "../validators.js";

export const promptsRouter = new Hono()
  .get("/prompts", async (c) => {
    const prompts = await listPrompts();
    return c.json(prompts);
  })
  .post("/prompts", validate("json", createPromptSchema), async (c) => {
    const prompt = await createPrompt(c.req.valid("json"));
    return c.json(prompt, 201);
  })
  .delete("/prompts/:id", validate("param", idParamSchema), async (c) => {
    await deletePrompt(c.req.valid("param").id);
    return c.body(null, 204);
  });
