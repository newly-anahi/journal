import { Hono } from "hono";

import { createTag, createTagSchema, deleteTag, listTags } from "../db/tags.js";
import { idParamSchema, validate } from "../validators.js";

export const tagsRouter = new Hono()
  .get("/tags", async (c) => {
    const tags = await listTags();
    return c.json(tags);
  })
  .post("/tags", validate("json", createTagSchema), async (c) => {
    const tag = await createTag(c.req.valid("json"));
    return c.json(tag, 201);
  })
  .delete("/tags/:id", validate("param", idParamSchema), async (c) => {
    await deleteTag(c.req.valid("param").id);
    return c.body(null, 204);
  });
