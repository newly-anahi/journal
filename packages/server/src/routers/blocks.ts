import { Hono } from "hono";

import {
  deleteBlock,
  listBlocks,
  saveBlock,
  saveBlockSchema,
} from "../db/blocks.js";
import { idParamSchema, validate } from "../validators.js";

export const blocksRouter = new Hono()
  .get("/blocks", async (c) => {
    const blocks = await listBlocks();
    return c.json(blocks);
  })
  .put(
    "/blocks/:id",
    validate("param", idParamSchema),
    validate("json", saveBlockSchema),
    async (c) => {
      const block = await saveBlock(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(block);
    },
  )
  .delete("/blocks/:id", validate("param", idParamSchema), async (c) => {
    await deleteBlock(c.req.valid("param").id);
    return c.body(null, 204);
  });
