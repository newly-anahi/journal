import { Hono } from "hono";

import {
  deleteEvent,
  listEvents,
  saveEvent,
  saveEventSchema,
} from "../db/events.js";
import { idParamSchema, validate } from "../validators.js";

export const eventsRouter = new Hono()
  .get("/events", async (c) => {
    const events = await listEvents();
    return c.json(events);
  })
  .put(
    "/events/:id",
    validate("param", idParamSchema),
    validate("json", saveEventSchema),
    async (c) => {
      const event = await saveEvent(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(event);
    },
  )
  .delete("/events/:id", validate("param", idParamSchema), async (c) => {
    await deleteEvent(c.req.valid("param").id);
    return c.body(null, 204);
  });
