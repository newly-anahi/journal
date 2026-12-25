import {
  Delete,
  Insert,
  Op,
  PromptGroupTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { PromptGroup } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";

export const createPromptGroupSchema = z.object({
  name: ciphertext,
  description: ciphertext.nullable().optional(),
});

// Partial (PATCH): a field left out stays as it is.
export const updatePromptGroupSchema = z
  .object({ name: ciphertext.optional() })
  .refine((body) => body.name !== undefined, "Must send name");

export const listPromptGroups = async (): Promise<PromptGroup.t[]> => {
  using client = await smartClient();
  return await Select(...PromptGroupTable.star)
    .from(PromptGroupTable)
    .many(client);
};

export const createPromptGroup = async (
  input: z.infer<typeof createPromptGroupSchema>,
): Promise<PromptGroup.t> => {
  using client = await smartClient();
  return await Insert(PromptGroupTable)
    .values({ name: input.name, description: input.description ?? null })
    .returning(...PromptGroupTable.star)
    .one(client);
};

export const updatePromptGroup = async (
  id: string,
  input: z.infer<typeof updatePromptGroupSchema>,
): Promise<PromptGroup.t> => {
  using client = await smartClient();
  const row = await Update(PromptGroupTable)
    .set({ ...(input.name !== undefined ? { name: input.name } : {}) })
    .where(Op.eq(PromptGroupTable.c.id, id))
    .returning(...PromptGroupTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound("No such prompt group");

  return row;
};

export const deletePromptGroup = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(PromptGroupTable)
    .where(Op.eq(PromptGroupTable.c.id, id))
    .execute(client);
};
