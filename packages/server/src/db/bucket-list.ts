import {
  BucketListCompletionTable,
  BucketListItemTable,
  BucketListTagTable,
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
  TagTable,
  Update,
} from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { toDbDate } from "./entries.js";

export const createBucketListItemSchema = z.object({
  text: z.string().min(1),
  tag_ids: z.array(z.uuid()).optional(),
});

type CreateBucketListItem = z.infer<typeof createBucketListItemSchema>;

export const updateBucketListItemSchema = z.object({
  text: z.string().min(1).optional(),
  tag_ids: z.array(z.uuid()).optional(),
});

type UpdateBucketListItem = z.infer<typeof updateBucketListItemSchema>;

export const createCompletionSchema = z.object({
  entry_date: z.iso.date().optional(),
});

type CreateCompletion = z.infer<typeof createCompletionSchema>;

// entry_date not given -- logged from the entry tab, always with an entry_date
// in hand (see tasks.ts's identical today() -- no dedicated standalone page
// exists for either domain, both only get marked done from inside an entry).
const today = (): string => DateTime.now().toISODate();

const toApiCompletion = (row: {
  id: string;
  bucket_list_item_id: string;
  done_date: Date;
}) => ({
  id: row.id,
  done_date: DateTime.fromJSDate(row.done_date, { zone: "utc" }).toISODate()!,
});

const toApiItem = (
  row: { id: string; text: string; created_at: Date },
  completions: Array<ReturnType<typeof toApiCompletion>>,
  tags: Array<{ id: string; name: string }>,
) => ({
  id: row.id,
  text: row.text,
  created_at: row.created_at.toISOString(),
  completions,
  tags,
});

// Small/personal-scale data -- fetch each table unfiltered and assemble in
// JS rather than joining (see piqued-orm.md). Zero-completion items first
// (oldest created first, same "growing to-do" ordering as tasks), then
// completed items sorted most-recently-done first -- still fully visible
// and re-doable, just sorted to the bottom.
export const listBucketListItems = async (): Promise<
  Array<ReturnType<typeof toApiItem>>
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
  const tagRows = await Select(...TagTable.star)
    .from(TagTable)
    .orderBy(TagTable.c.name, "asc")
    .many(client);

  const tagsById = new Map(tagRows.map((tag) => [tag.id, tag]));
  const tagsByItem = new Map<string, Array<{ id: string; name: string }>>();
  for (const link of tagLinkRows) {
    const tag = tagsById.get(link.tag_id);
    if (!tag) continue;
    const list = tagsByItem.get(link.bucket_list_item_id) ?? [];
    list.push(tag);
    tagsByItem.set(link.bucket_list_item_id, list);
  }

  const completionsByItem = new Map<
    string,
    Array<ReturnType<typeof toApiCompletion>>
  >();
  for (const row of completionRows) {
    const list = completionsByItem.get(row.bucket_list_item_id) ?? [];
    list.push(toApiCompletion(row));
    completionsByItem.set(row.bucket_list_item_id, list);
  }
  for (const list of completionsByItem.values()) {
    list.sort((a, b) => (a.done_date < b.done_date ? 1 : -1));
  }

  const assembled = items.map((item) =>
    toApiItem(
      item,
      completionsByItem.get(item.id) ?? [],
      tagsByItem.get(item.id) ?? [],
    ),
  );
  const notDone = assembled.filter((item) => item.completions.length === 0);
  const done = assembled
    .filter((item) => item.completions.length > 0)
    .sort((a, b) =>
      a.completions[0]!.done_date < b.completions[0]!.done_date ? 1 : -1,
    );
  return [...notDone, ...done];
};

export const createBucketListItem = async (
  input: CreateBucketListItem,
): Promise<ReturnType<typeof toApiItem>> => {
  using client = await smartClient();
  const row = await Insert(BucketListItemTable)
    .values({ text: input.text })
    .returning(...BucketListItemTable.star)
    .one(client);

  const tagIds = input.tag_ids ?? [];
  for (const tagId of tagIds) {
    await Insert(BucketListTagTable)
      .values({ bucket_list_item_id: row.id, tag_id: tagId })
      .execute(client);
  }
  const tags = tagIds.length
    ? await Select(...TagTable.star)
        .from(TagTable)
        .where(Op.in_(TagTable.c.id, tagIds))
        .orderBy(TagTable.c.name, "asc")
        .many(client)
    : [];
  return toApiItem(row, [], tags);
};

export const updateBucketListItem = async (
  id: string,
  input: UpdateBucketListItem,
): Promise<ReturnType<typeof toApiItem> | undefined> => {
  using client = await smartClient();
  // Only tag_ids may be given (no text change) -- an empty SET clause is
  // invalid SQL, so skip the UPDATE entirely and just fetch the row.
  const row =
    input.text !== undefined
      ? await Update(BucketListItemTable)
          .set({ text: input.text })
          .where(Op.eq(BucketListItemTable.c.id, id))
          .returning(...BucketListItemTable.star)
          .opt(client)
      : await Select(...BucketListItemTable.star)
          .from(BucketListItemTable)
          .where(Op.eq(BucketListItemTable.c.id, id))
          .opt(client);
  if (!row) return undefined;

  // Full-replace, not incremental -- the client always sends the complete
  // desired tag set, same as entries' PUT semantics.
  if (input.tag_ids !== undefined) {
    await Delete(BucketListTagTable)
      .where(Op.eq(BucketListTagTable.c.bucket_list_item_id, id))
      .execute(client);
    for (const tagId of input.tag_ids) {
      await Insert(BucketListTagTable)
        .values({ bucket_list_item_id: id, tag_id: tagId })
        .execute(client);
    }
  }

  const completionRows = await Select(...BucketListCompletionTable.star)
    .from(BucketListCompletionTable)
    .where(Op.eq(BucketListCompletionTable.c.bucket_list_item_id, id))
    .many(client);
  const tagLinkRows = await Select(...BucketListTagTable.star)
    .from(BucketListTagTable)
    .where(Op.eq(BucketListTagTable.c.bucket_list_item_id, id))
    .many(client);
  const tags = tagLinkRows.length
    ? await Select(...TagTable.star)
        .from(TagTable)
        .where(
          Op.in_(
            TagTable.c.id,
            tagLinkRows.map((link) => link.tag_id),
          ),
        )
        .orderBy(TagTable.c.name, "asc")
        .many(client)
    : [];
  const completions = completionRows
    .map(toApiCompletion)
    .sort((a, b) => (a.done_date < b.done_date ? 1 : -1));
  return toApiItem(row, completions, tags);
};

// Delete completions and tag links first -- neither has ON DELETE CASCADE.
export const deleteBucketListItem = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(BucketListCompletionTable)
    .where(Op.eq(BucketListCompletionTable.c.bucket_list_item_id, id))
    .execute(client);
  await Delete(BucketListTagTable)
    .where(Op.eq(BucketListTagTable.c.bucket_list_item_id, id))
    .execute(client);
  await Delete(BucketListItemTable)
    .where(Op.eq(BucketListItemTable.c.id, id))
    .execute(client);
};

// entry_date given -- logged from that entry's Task tab, backdated to the
// entry's day instead of today (see the implicit-link rule in tasks.ts).
export const createCompletion = async (
  itemId: string,
  input: CreateCompletion,
): Promise<ReturnType<typeof toApiCompletion>> => {
  using client = await smartClient();
  const row = await Insert(BucketListCompletionTable)
    .values({
      bucket_list_item_id: itemId,
      done_date: toDbDate(input.entry_date ?? today()),
    })
    .returning(...BucketListCompletionTable.star)
    .one(client);
  return toApiCompletion(row);
};

export const deleteCompletion = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(BucketListCompletionTable)
    .where(Op.eq(BucketListCompletionTable.c.id, id))
    .execute(client);
};
