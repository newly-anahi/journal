import { Hono } from "hono";

import {
  createPromptGroup,
  createPromptGroupSchema,
  deletePromptGroup,
  listPromptGroups,
  updatePromptGroup,
  updatePromptGroupSchema,
} from "../db/prompt-groups.js";
import { idParamSchema, validate } from "../validators.js";

export const promptGroupsRouter = new Hono()
  .get("/prompt-groups", async (c) => {
    const groups = await listPromptGroups();
    return c.json(groups);
  })
  .post(
    "/prompt-groups",
    validate("json", createPromptGroupSchema),
    async (c) => {
      const group = await createPromptGroup(c.req.valid("json"));
      return c.json(group, 201);
    },
  )
  .patch(
    "/prompt-groups/:id",
    validate("param", idParamSchema),
    validate("json", updatePromptGroupSchema),
    async (c) => {
      const group = await updatePromptGroup(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(group);
    },
  )
  .delete("/prompt-groups/:id", validate("param", idParamSchema), async (c) => {
    await deletePromptGroup(c.req.valid("param").id);
    return c.body(null, 204);
  });
