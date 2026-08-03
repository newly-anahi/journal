import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";

import { createTag, createTagSchema, deleteTag, listTags } from "../db/tags.js";

export const tagsRouter = new Hono()
  .get("/tags", async (c) => {
    const tags = await listTags();
    return c.json(tags);
  })
  .post("/tags", zValidator("json", createTagSchema), async (c) => {
    const tag = await createTag(c.req.valid("json"));
    return c.json(tag, 201);
  })
  .delete("/tags/:id", async (c) => {
    await deleteTag(c.req.param("id"));
    return c.body(null, 204);
  });
