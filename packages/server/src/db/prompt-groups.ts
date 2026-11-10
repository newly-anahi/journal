import {
  Delete,
  Insert,
  Op,
  PromptGroupTable,
  Select,
  smartClient,
} from "@journal/db";
import type { PromptGroup } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";

export const createPromptGroupSchema = z.object({
  name: ciphertext,
  description: ciphertext.nullable().optional(),
});

export const listPromptGroups = async (): Promise<PromptGroup.t[]> => {
  using client = await smartClient();
  return Select(...PromptGroupTable.star)
    .from(PromptGroupTable)
    .many(client);
};

export const createPromptGroup = async (
  input: z.infer<typeof createPromptGroupSchema>,
): Promise<PromptGroup.t> => {
  using client = await smartClient();
  return Insert(PromptGroupTable)
    .values({ name: input.name, description: input.description ?? null })
    .returning(...PromptGroupTable.star)
    .one(client);
};

export const deletePromptGroup = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(PromptGroupTable)
    .where(Op.eq(PromptGroupTable.c.id, id))
    .execute(client);
};
