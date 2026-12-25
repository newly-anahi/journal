import { Hono } from "hono";

import {
  createPromptResponse,
  createPromptResponseSchema,
  createPromptResponsesFromGroup,
  createPromptResponsesFromGroupSchema,
  deletePromptResponse,
  listAnsweredPromptResponses,
  listPromptResponsesForEntry,
  updatePromptResponse,
  updatePromptResponseSchema,
} from "../db/prompt-responses.js";
import { idParamSchema, validate } from "../validators.js";

export const promptResponsesRouter = new Hono()
  .get("/prompt-responses", async (c) => {
    const responses = await listAnsweredPromptResponses();
    return c.json(responses);
  })
  .get(
    "/entries/:id/prompt-responses",
    validate("param", idParamSchema),
    async (c) => {
      const responses = await listPromptResponsesForEntry(
        c.req.valid("param").id,
      );
      return c.json(responses);
    },
  )
  .post(
    "/entries/:id/prompt-responses",
    validate("param", idParamSchema),
    validate("json", createPromptResponseSchema),
    async (c) => {
      const response = await createPromptResponse(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(response, 201);
    },
  )
  .post(
    "/entries/:id/prompt-groups",
    validate("param", idParamSchema),
    validate("json", createPromptResponsesFromGroupSchema),
    async (c) => {
      const responses = await createPromptResponsesFromGroup(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(responses, 201);
    },
  )
  .patch(
    "/prompt-responses/:id",
    validate("param", idParamSchema),
    validate("json", updatePromptResponseSchema),
    async (c) => {
      const response = await updatePromptResponse(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(response);
    },
  )
  .delete(
    "/prompt-responses/:id",
    validate("param", idParamSchema),
    async (c) => {
      await deletePromptResponse(c.req.valid("param").id);
      return c.body(null, 204);
    },
  );
