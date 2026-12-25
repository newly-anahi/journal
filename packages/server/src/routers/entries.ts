import { Hono } from "hono";

import {
  createEntry,
  createEntrySchema,
  deleteEntry,
  listEntries,
  updateEntry,
  updateEntrySchema,
} from "../db/entries.js";
import { idParamSchema, validate } from "../validators.js";

export const entriesRouter = new Hono()
  .get("/entries", async (c) => {
    const entries = await listEntries();
    return c.json(entries);
  })
  .post("/entries", validate("json", createEntrySchema), async (c) => {
    const entry = await createEntry(c.req.valid("json"));
    return c.json(entry);
  })
  .patch(
    "/entries/:id",
    validate("param", idParamSchema),
    validate("json", updateEntrySchema),
    async (c) => {
      const entry = await updateEntry(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(entry);
    },
  )
  .delete("/entries/:id", validate("param", idParamSchema), async (c) => {
    await deleteEntry(c.req.valid("param").id);
    return c.body(null, 204);
  });
