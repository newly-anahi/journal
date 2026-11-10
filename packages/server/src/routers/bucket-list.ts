import { Hono } from "hono";

import {
  createBucketListCompletion,
  createBucketListCompletionSchema,
  createBucketListItem,
  createBucketListItemSchema,
  deleteBucketListCompletion,
  deleteBucketListItem,
  listBucketListItems,
  updateBucketListItem,
  updateBucketListItemSchema,
} from "../db/bucket-list.js";
import { idParamSchema, validate } from "../validators.js";

export const bucketListRouter = new Hono()
  .get("/bucket-list", async (c) => {
    const items = await listBucketListItems();
    return c.json(items);
  })
  .post(
    "/bucket-list",
    validate("json", createBucketListItemSchema),
    async (c) => {
      const item = await createBucketListItem(c.req.valid("json"));
      return c.json(item, 201);
    },
  )
  .patch(
    "/bucket-list/:id",
    validate("param", idParamSchema),
    validate("json", updateBucketListItemSchema),
    async (c) => {
      const item = await updateBucketListItem(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(item);
    },
  )
  .delete("/bucket-list/:id", validate("param", idParamSchema), async (c) => {
    await deleteBucketListItem(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post(
    "/bucket-list/:id/completions",
    validate("param", idParamSchema),
    validate("json", createBucketListCompletionSchema),
    async (c) => {
      const completion = await createBucketListCompletion(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(completion, 201);
    },
  )
  .delete(
    "/bucket-list-completions/:id",
    validate("param", idParamSchema),
    async (c) => {
      await deleteBucketListCompletion(c.req.valid("param").id);
      return c.body(null, 204);
    },
  );
