import {
  BucketListCompletionTable,
  BucketListItemTable,
  BucketListTagTable,
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
} from "@journal/db";
import type {
  BucketListCompletion,
  BucketListItem,
  SmartClient,
} from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";

export const createBucketListItemSchema = z.object({
  text: ciphertext,
  tag_ids: z.array(z.uuid()).optional(),
});

// Partial (PATCH) over the item's own fields, of which only the tags can
// change. `tag_ids` replaces the item's whole tag set.
export const updateBucketListItemSchema = z.object({
  tag_ids: z.array(z.uuid()),
});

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
  tagIds: string[],
) => ({
  id: row.id,
  text: row.text,
  completions,
  tag_ids: tagIds,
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

// One INSERT for every link: the builder inserts one row per statement.
// A tag id that doesn't exist fails the foreign key, so the caller's
// transaction rolls back.
const INSERT_TAG_LINKS = `
  INSERT INTO bucket_list_tag (bucket_list_item_id, tag_id)
  SELECT $1::uuid, unnest($2::uuid[])
`;

const insertTagLinks = async (
  client: SmartClient,
  itemId: string,
  tagIds: string[],
): Promise<void> => {
  await client.query(INSERT_TAG_LINKS, [itemId, tagIds]);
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
  const tagLinkRows = await Select(...BucketListTagTable.star)
    .from(BucketListTagTable)
    .many(client);

  const tagIdsByItem = new Map<string, string[]>();
  for (const link of tagLinkRows) {
    const tagIds = tagIdsByItem.get(link.bucket_list_item_id) ?? [];
    tagIds.push(link.tag_id);
    tagIdsByItem.set(link.bucket_list_item_id, tagIds);
  }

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
    toApiBucketListItem(
      item,
      completionsByItem.get(item.id) ?? [],
      tagIdsByItem.get(item.id) ?? [],
    ),
  );
  const notDone = assembled.filter((item) => item.completions.length === 0);
  const done = assembled
    .filter((item) => item.completions.length > 0)
    .sort((a, b) => latestDoneDate(b).localeCompare(latestDoneDate(a)));
  return [...notDone, ...done];
};

/** Creates the item with its tags in one transaction. An unknown tag id is a 404 and creates nothing. */
export const createBucketListItem = async (
  input: z.infer<typeof createBucketListItemSchema>,
): Promise<ReturnType<typeof toApiBucketListItem>> => {
  using client = await smartClient();
  const tagIds = input.tag_ids ?? [];

  const row = await client.tx(async (tx) => {
    const inserted = await Insert(BucketListItemTable)
      .values({ text: input.text })
      .returning(...BucketListItemTable.star)
      .one(tx);
    await insertTagLinks(tx, inserted.id, tagIds);

    return inserted;
  });
  return toApiBucketListItem(row, [], tagIds);
};

/** Replaces the item's whole tag set in one transaction. An unknown tag id is a 404 and leaves the old tags. */
export const updateBucketListItem = async (
  id: string,
  input: z.infer<typeof updateBucketListItemSchema>,
): Promise<ReturnType<typeof toApiBucketListItem>> => {
  using client = await smartClient();

  const { row, completionRows, tagIds } = await client.tx(async (tx) => {
    // Locks the item row: concurrent PATCHes of one item run one at a time
    const found = await Select(...BucketListItemTable.star)
      .from(BucketListItemTable)
      .where(Op.eq(BucketListItemTable.c.id, id))
      .forUpdate()
      .opt(tx);
    if (found === undefined) throw new NotFound();

    await Delete(BucketListTagTable)
      .where(Op.eq(BucketListTagTable.c.bucket_list_item_id, id))
      .execute(tx);
    await insertTagLinks(tx, id, input.tag_ids);

    const completions = await Select(...BucketListCompletionTable.star)
      .from(BucketListCompletionTable)
      .where(Op.eq(BucketListCompletionTable.c.bucket_list_item_id, id))
      .many(tx);

    const links = await Select(...BucketListTagTable.star)
      .from(BucketListTagTable)
      .where(Op.eq(BucketListTagTable.c.bucket_list_item_id, id))
      .many(tx);

    return {
      row: found,
      completionRows: completions,
      tagIds: links.map((link) => link.tag_id),
    };
  });

  const completions = completionRows
    .map(toApiBucketListCompletion)
    .sort(byDoneDateDescending);
  return toApiBucketListItem(row, completions, tagIds);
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
