import { Hono } from "hono";

import {
  createNotification,
  createNotificationSchema,
  deleteNotification,
  habitNotificationsSchema,
  listNotifications,
  setHabitNotifications,
  updateNotification,
  updateNotificationSchema,
} from "../db/notifications.js";
import { idParamSchema, validate } from "../validators.js";

export const notificationsRouter = new Hono()
  .get("/notifications", async (c) => {
    const notifications = await listNotifications();
    return c.json(notifications);
  })
  .post(
    "/notifications",
    validate("json", createNotificationSchema),
    async (c) => {
      const notification = await createNotification(c.req.valid("json"));
      return c.json(notification, 201);
    },
  )
  .patch(
    "/notifications/:id",
    validate("param", idParamSchema),
    validate("json", updateNotificationSchema),
    async (c) => {
      const notification = await updateNotification(
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      return c.json(notification);
    },
  )
  .delete("/notifications/:id", validate("param", idParamSchema), async (c) => {
    await deleteNotification(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .put(
    "/habits/:id/notifications",
    validate("param", idParamSchema),
    validate("json", habitNotificationsSchema),
    async (c) => {
      await setHabitNotifications(c.req.valid("param").id, c.req.valid("json"));
      return c.body(null, 204);
    },
  );
