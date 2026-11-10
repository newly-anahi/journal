import { Delete, Insert, Op, Select, smartClient, TagTable } from "@journal/db";
import type { Tag } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";

export const createTagSchema = z.object({
  name: ciphertext,
});

export const listTags = async (): Promise<Tag.t[]> => {
  using client = await smartClient();
  return Select(...TagTable.star)
    .from(TagTable)
    .many(client);
};

export const createTag = async (
  input: z.infer<typeof createTagSchema>,
): Promise<Tag.t> => {
  using client = await smartClient();
  return Insert(TagTable)
    .values({ name: input.name })
    .returning(...TagTable.star)
    .one(client);
};

export const deleteTag = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(TagTable).where(Op.eq(TagTable.c.id, id)).execute(client);
};
