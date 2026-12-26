import {
  BucketListCompletionTable,
  BucketListItemTable,
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type {
  BucketListCompletion,
  BucketListItem,
  SmartClient,
} from "@journal/db";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

// `id` is the client's own, so a create can be sent again.
export const createBucketListItemSchema = z.object({
  id: z.uuid().optional(),
  text: ciphertext,
  description: ciphertext.nullable().optional(),
  location: ciphertext.nullable().optional(),
});

// Partial (PATCH): a field left out stays as it is. `description` and
// `location` are null for none.
export const updateBucketListItemSchema = z
  .object({
    text: ciphertext.optional(),
    description: ciphertext.nullable().optional(),
    location: ciphertext.nullable().optional(),
  })
  .refine(
    (body) => Object.values(body).some((value) => value !== undefined),
    "Must send at least one of text, description, location",
  );

export const createBucketListCompletionSchema = z.object({
  done_date: calendarDate,
});

const toApiBucketListCompletion = (row: BucketListCompletion.t) => ({
  id: row.id,
  done_date: row.done_date.toISODate(),
});

const toApiBucketListItem = (
  row: BucketListItem.t,
  completions: Array<ReturnType<typeof toApiBucketListCompletion>>,
) => ({
  id: row.id,
  text: row.text,
  description: row.description,
  location: row.location,
  completions,
});

const byDoneDateDescending = (
  a: ReturnType<typeof toApiBucketListCompletion>,
  b: ReturnType<typeof toApiBucketListCompletion>,
): number => {
  return b.done_date.localeCompare(a.done_date);
};

const latestDoneDate = (
  item: ReturnType<typeof toApiBucketListItem>,
): string => {
  const latest = item.completions.at(0);
  if (latest === undefined) throw new Error("Item has no completions");

  return latest.done_date;
};

const completionsOf = async (
  client: SmartClient,
  itemId: string,
): Promise<Array<ReturnType<typeof toApiBucketListCompletion>>> => {
  const rows = await Select(...BucketListCompletionTable.star)
    .from(BucketListCompletionTable)
    .where(Op.eq(BucketListCompletionTable.c.bucket_list_item_id, itemId))
    .many(client);

  return rows.map(toApiBucketListCompletion).sort(byDoneDateDescending);
};

// Fetches each table whole and joins in JS: the data is small.
// Items with no completions first, oldest first; then the rest, most recently done first.
export const listBucketListItems = async (): Promise<
  Array<ReturnType<typeof toApiBucketListItem>>
> => {
  using client = await smartClient();
  const items = await Select(...BucketListItemTable.star)
    .from(BucketListItemTable)
    .orderBy(BucketListItemTable.c.created_at, "asc")
    .many(client);
  const completionRows = await Select(...BucketListCompletionTable.star)
    .from(BucketListCompletionTable)
    .many(client);

  const completionsByItem = new Map<
    string,
    Array<ReturnType<typeof toApiBucketListCompletion>>
  >();
  for (const row of completionRows) {
    const completions = completionsByItem.get(row.bucket_list_item_id) ?? [];
    completions.push(toApiBucketListCompletion(row));
    completionsByItem.set(row.bucket_list_item_id, completions);
  }
  for (const completions of completionsByItem.values()) {
    completions.sort(byDoneDateDescending);
  }

  const assembled = items.map((item) =>
    toApiBucketListItem(item, completionsByItem.get(item.id) ?? []),
  );
  const notDone = assembled.filter((item) => item.completions.length === 0);
  const done = assembled
    .filter((item) => item.completions.length > 0)
    .sort((a, b) => latestDoneDate(b).localeCompare(latestDoneDate(a)));
  return [...notDone, ...done];
};

/** Creates the item, or replaces these fields on the one with its id. */
export const createBucketListItem = async (
  input: z.infer<typeof createBucketListItemSchema>,
): Promise<ReturnType<typeof toApiBucketListItem>> => {
  using client = await smartClient();
  const id = input.id ?? randomUUID();
  const fields = {
    text: input.text,
    description: input.description ?? null,
    location: input.location ?? null,
  };

  const row = await Insert(BucketListItemTable)
    .values({ id, ...fields })
    .onConflictDoUpdate([BucketListItemTable.c.id], fields)
    .returning(...BucketListItemTable.star)
    .one(client);
  const completions = await completionsOf(client, id);

  return toApiBucketListItem(row, completions);
};

export const updateBucketListItem = async (
  id: string,
  input: z.infer<typeof updateBucketListItemSchema>,
): Promise<ReturnType<typeof toApiBucketListItem>> => {
  using client = await smartClient();
  const row = await Update(BucketListItemTable)
    .set({
      ...(input.text !== undefined ? { text: input.text } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
    })
    .where(Op.eq(BucketListItemTable.c.id, id))
    .returning(...BucketListItemTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  const completions = await completionsOf(client, id);
  return toApiBucketListItem(row, completions);
};

export const deleteBucketListItem = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(BucketListItemTable)
    .where(Op.eq(BucketListItemTable.c.id, id))
    .execute(client);
};

/**
 * Logs the item as done on `done_date`, once a day: a day already logged returns
 * its completion. A missing item is a 404.
 */
export const createBucketListCompletion = async (
  itemId: string,
  input: z.infer<typeof createBucketListCompletionSchema>,
): Promise<ReturnType<typeof toApiBucketListCompletion>> => {
  using client = await smartClient();
  const doneDate = calendarDateToDateTime(input.done_date);

  const row = await client.tx(async (tx) => {
    // Locks the item row: two ticks of one day take turns
    const item = await Select(BucketListItemTable.c.id)
      .from(BucketListItemTable)
      .where(Op.eq(BucketListItemTable.c.id, itemId))
      .forUpdate()
      .opt(tx);
    if (item === undefined) throw new NotFound();

    const logged = await Select(...BucketListCompletionTable.star)
      .from(BucketListCompletionTable)
      .where(Op.eq(BucketListCompletionTable.c.bucket_list_item_id, itemId))
      .where(Op.eq(BucketListCompletionTable.c.done_date, doneDate))
      .many(tx);
    const first = logged.at(0);
    if (first !== undefined) return first;

    return Insert(BucketListCompletionTable)
      .values({ bucket_list_item_id: itemId, done_date: doneDate })
      .returning(...BucketListCompletionTable.star)
      .one(tx);
  });
  return toApiBucketListCompletion(row);
};

export const deleteBucketListCompletion = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(BucketListCompletionTable)
    .where(Op.eq(BucketListCompletionTable.c.id, id))
    .execute(client);
};
