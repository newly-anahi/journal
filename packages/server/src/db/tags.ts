import {
  BucketListTagTable,
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
  TagTable,
} from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";

export const createTagSchema = z.object({
  name: ciphertext,
});

type CreateTag = z.infer<typeof createTagSchema>;

export const listTags = async (): Promise<
  Array<{ id: string; name: string }>
> => {
  using client = await smartClient();
  return Select(...TagTable.star)
    .from(TagTable)
    .many(client);
};

export const createTag = async (input: CreateTag) => {
  using client = await smartClient();
  return Insert(TagTable)
    .values({ name: input.name })
    .returning(...TagTable.star)
    .one(client);
};

// Delete its bucket-list links first -- bucket_list_tag has no ON DELETE
// CASCADE.
export const deleteTag = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(BucketListTagTable)
    .where(Op.eq(BucketListTagTable.c.tag_id, id))
    .execute(client);
  await Delete(TagTable).where(Op.eq(TagTable.c.id, id)).execute(client);
};
