import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";

import {
  createBucketListItem,
  createBucketListItemSchema,
  createCompletion,
  createCompletionSchema,
  deleteBucketListItem,
  deleteCompletion,
  listBucketListItems,
  updateBucketListItem,
  updateBucketListItemSchema,
} from "../db/bucket-list.js";

export const bucketListRouter = new Hono()
  .get("/bucket-list", async (c) => {
    const items = await listBucketListItems();
    return c.json(items);
  })
  .post(
    "/bucket-list",
    zValidator("json", createBucketListItemSchema),
    async (c) => {
      const item = await createBucketListItem(c.req.valid("json"));
      return c.json(item, 201);
    },
  )
  .patch(
    "/bucket-list/:id",
    zValidator("json", updateBucketListItemSchema),
    async (c) => {
      const item = await updateBucketListItem(
        c.req.param("id"),
        c.req.valid("json"),
      );
      if (!item) return c.json({ error: "Not found" }, 404);
      return c.json(item);
    },
  )
  .delete("/bucket-list/:id", async (c) => {
    await deleteBucketListItem(c.req.param("id"));
    return c.body(null, 204);
  })
  .post(
    "/bucket-list/:id/completions",
    zValidator("json", createCompletionSchema),
    async (c) => {
      const completion = await createCompletion(
        c.req.param("id"),
        c.req.valid("json"),
      );
      return c.json(completion, 201);
    },
  )
  .delete("/bucket-list-completions/:id", async (c) => {
    await deleteCompletion(c.req.param("id"));
    return c.body(null, 204);
  });
