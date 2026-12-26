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
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";

// Stored in order, each once.
const weekdays = z
  .array(z.number().int().min(1).max(7))
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

// `id` is the client's own, so a create can be sent again.
export const createPromptGroupSchema = z.object({
  id: z.uuid().optional(),
  name: ciphertext,
  description: ciphertext.nullable().optional(),
  days: weekdays.optional(),
});

// Partial (PATCH): a field left out stays as it is.
export const updatePromptGroupSchema = z
  .object({ name: ciphertext.optional(), days: weekdays.optional() })
  .refine(
    (body) => body.name !== undefined || body.days !== undefined,
    "Must send at least one of name, days",
  );

export const listPromptGroups = async (): Promise<PromptGroup.t[]> => {
  using client = await smartClient();
  return await Select(...PromptGroupTable.star)
    .from(PromptGroupTable)
    .many(client);
};

/** Creates the group, or replaces these fields on the one with its id. */
export const createPromptGroup = async (
  input: z.infer<typeof createPromptGroupSchema>,
): Promise<PromptGroup.t> => {
  using client = await smartClient();
  const id = input.id ?? randomUUID();
  const fields = {
    name: input.name,
    description: input.description ?? null,
    days: input.days ?? [],
  };

  return await Insert(PromptGroupTable)
    .values({ id, ...fields })
    .onConflictDoUpdate([PromptGroupTable.c.id], fields)
    .returning(...PromptGroupTable.star)
    .one(client);
};

export const updatePromptGroup = async (
  id: string,
  input: z.infer<typeof updatePromptGroupSchema>,
): Promise<PromptGroup.t> => {
  using client = await smartClient();
  const row = await Update(PromptGroupTable)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.days !== undefined ? { days: input.days } : {}),
    })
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
