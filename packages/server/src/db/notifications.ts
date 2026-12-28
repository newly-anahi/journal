import {
  cast,
  Delete,
  HabitTable,
  Insert,
  NotificationHabitTable,
  NotificationTable,
  Op,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { Notification, NotificationHabit, SmartClient } from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";

export const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Must be HH:MM");
export const days = z
  .array(z.number().int().min(1).max(7))
  .min(1)
  .refine(
    (list) => new Set(list).size === list.length,
    "A day is listed twice",
  );

const fields = {
  name: ciphertext,
  time,
  days,
  minutes: z.number().int().min(1).max(1439).nullable(),
  todos: z.boolean(),
  notifies: z.boolean(),
  habit_ids: z.array(z.uuid()),
};

// `id` is the client's own, so a create can be sent again.
export const createNotificationSchema = z.object({ id: z.uuid(), ...fields });

// Partial (PATCH): a field left out stays as it is, null minutes clears it.
export const updateNotificationSchema = z
  .object(fields)
  .partial()
  .refine(
    (body) => Object.values(body).some((value) => value !== undefined),
    "Must send at least one field",
  );

export const habitNotificationsSchema = z.object({
  notification_ids: z.array(z.uuid()),
});

// Sent as typed: Postgres reads no DateTime's ISO string as a time.
export const toColumnTime = (value: string) => {
  return cast<DateTime, "time">(value, "time");
};

const toApiNotification = (
  row: Notification.t,
  held: NotificationHabit.t[],
) => ({
  id: row.id,
  number: row.number,
  name: row.name,
  time: row.time.toFormat("HH:mm"),
  days: row.days,
  minutes: row.minutes,
  todos: row.todos,
  notifies: row.notifies,
  habit_ids: held.map((link) => link.habit_id).sort(),
});

type ApiNotification = ReturnType<typeof toApiNotification>;

const listHeld = async (
  client: SmartClient,
  notificationId: string,
): Promise<NotificationHabit.t[]> => {
  return Select(...NotificationHabitTable.star)
    .from(NotificationHabitTable)
    .where(Op.eq(NotificationHabitTable.c.notification_id, notificationId))
    .many(client);
};

const addHabit = async (
  client: SmartClient,
  notificationId: string,
  habitId: string,
): Promise<void> => {
  await Insert(NotificationHabitTable)
    .values({ notification_id: notificationId, habit_id: habitId })
    .onConflictDoNothing([
      NotificationHabitTable.c.notification_id,
      NotificationHabitTable.c.habit_id,
    ])
    .execute(client);
};

const DELETE_OTHER_HABITS = `
  DELETE FROM notification_habit
  WHERE notification_id = $1
    AND habit_id != ALL($2::uuid[])
`;

const DELETE_OTHER_NOTIFICATIONS = `
  DELETE FROM notification_habit
  WHERE habit_id = $1
    AND notification_id != ALL($2::uuid[])
`;

// A missing habit fails the foreign key: a 404.
const replaceHabits = async (
  client: SmartClient,
  notificationId: string,
  habitIds: string[],
): Promise<void> => {
  for (const habitId of habitIds) {
    await addHabit(client, notificationId, habitId);
  }
  await client.query(DELETE_OTHER_HABITS, [notificationId, habitIds]);
};

/** Every notification, by `number`. */
export const listNotifications = async (): Promise<ApiNotification[]> => {
  using client = await smartClient();
  const rows = await Select(...NotificationTable.star)
    .from(NotificationTable)
    .orderBy(NotificationTable.c.number, "asc")
    .many(client);
  const links = await Select(...NotificationHabitTable.star)
    .from(NotificationHabitTable)
    .many(client);

  return rows.map((row) =>
    toApiNotification(
      row,
      links.filter((link) => link.notification_id === row.id),
    ),
  );
};

/** Creates it, or replaces the fields on the one with its id, `number` kept. */
export const createNotification = async (
  input: z.infer<typeof createNotificationSchema>,
): Promise<ApiNotification> => {
  using client = await smartClient();

  return await client.tx(async (tx) => {
    const replaced = {
      name: input.name,
      time: toColumnTime(input.time),
      days: input.days,
      minutes: input.minutes,
      todos: input.todos,
      notifies: input.notifies,
    };
    const row = await Insert(NotificationTable)
      .values({ id: input.id, ...replaced, created_at: DateTime.utc() })
      .onConflictDoUpdate([NotificationTable.c.id], replaced)
      .returning(...NotificationTable.star)
      .one(tx);
    await replaceHabits(tx, row.id, input.habit_ids);

    return toApiNotification(row, await listHeld(tx, row.id));
  });
};

/** A missing notification or habit is a 404. */
export const updateNotification = async (
  id: string,
  input: z.infer<typeof updateNotificationSchema>,
): Promise<ApiNotification> => {
  using client = await smartClient();

  return await client.tx(async (tx) => {
    const { habit_ids: habitIds, time: atTime, ...rest } = input;
    const changes = {
      ...Object.fromEntries(
        Object.entries(rest).filter(([, value]) => value !== undefined),
      ),
      ...(atTime !== undefined ? { time: toColumnTime(atTime) } : {}),
    };

    const row =
      Object.keys(changes).length === 0
        ? await Select(...NotificationTable.star)
            .from(NotificationTable)
            .where(Op.eq(NotificationTable.c.id, id))
            .opt(tx)
        : await Update(NotificationTable)
            .set(changes)
            .where(Op.eq(NotificationTable.c.id, id))
            .returning(...NotificationTable.star)
            .opt(tx);
    if (row === undefined) throw new NotFound();

    if (habitIds !== undefined) await replaceHabits(tx, id, habitIds);

    return toApiNotification(row, await listHeld(tx, id));
  });
};

export const deleteNotification = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(NotificationTable)
    .where(Op.eq(NotificationTable.c.id, id))
    .execute(client);
};

/** The habit in exactly these. A missing habit or notification is a 404. */
export const setHabitNotifications = async (
  habitId: string,
  input: z.infer<typeof habitNotificationsSchema>,
): Promise<void> => {
  using client = await smartClient();

  await client.tx(async (tx) => {
    // An empty list inserts nothing for the foreign key to check.
    const habit = await Select(HabitTable.c.id)
      .from(HabitTable)
      .where(Op.eq(HabitTable.c.id, habitId))
      .opt(tx);
    if (habit === undefined) throw new NotFound();

    const ids = input.notification_ids;
    for (const notificationId of ids) {
      await addHabit(tx, notificationId, habitId);
    }
    await tx.query(DELETE_OTHER_NOTIFICATIONS, [habitId, ids]);
  });
};
