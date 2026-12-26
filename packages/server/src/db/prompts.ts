import {
  Delete,
  Op,
  PromptGroupTable,
  PromptTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { Prompt } from "@journal/db";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";

// `id` is the client's own, so a create can be sent again.
export const createPromptSchema = z.object({
  id: z.uuid().optional(),
  group_id: z.uuid(),
  text: ciphertext,
});

export const updatePromptSchema = z.object({
  text: ciphertext,
});

const toApiPrompt = (row: Prompt.t) => ({
  id: row.id,
  group_id: row.group_id,
  position: row.position,
  text: row.text,
});

// Unfiltered: a personal prompt bank is small.
export const listPrompts = async (): Promise<
  Array<ReturnType<typeof toApiPrompt>>
> => {
  using client = await smartClient();
  const rows = await Select(...PromptTable.star)
    .from(PromptTable)
    .orderBy(PromptTable.c.group_id, "asc")
    .orderBy(PromptTable.c.position, "asc")
    .many(client);
  return rows.map(toApiPrompt);
};

// Position and insert in one statement, so the max is read after the group lock.
const INSERT_PROMPT_AT_END = `
  INSERT INTO prompt (id, group_id, text, position)
  SELECT $3::uuid, $1::uuid, $2, COALESCE(MAX(position), 0) + 1
  FROM prompt
  WHERE group_id = $1
  ON CONFLICT (id) DO UPDATE SET text = EXCLUDED.text
  RETURNING *
`;

/**
 * Appends the prompt to its group, or rewords the one with its id, where it is.
 * A missing group is a 404.
 */
export const createPrompt = async (
  input: z.infer<typeof createPromptSchema>,
): Promise<ReturnType<typeof toApiPrompt>> => {
  using client = await smartClient();

  const row = await client.tx(async (tx) => {
    // Locks the group row: concurrent creates in one group run one at a time
    const group = await Select(PromptGroupTable.c.id)
      .from(PromptGroupTable)
      .where(Op.eq(PromptGroupTable.c.id, input.group_id))
      .forUpdate()
      .opt(tx);
    if (group === undefined) throw new NotFound("No such prompt group");

    const inserted = await tx.query<Prompt.t>(INSERT_PROMPT_AT_END, [
      input.group_id,
      input.text,
      input.id ?? randomUUID(),
    ]);
    return inserted.rows.at(0);
  });
  if (row === undefined) throw new Error("Prompt insert returned no row");

  return toApiPrompt(row);
};

/** Rewords the prompt. Responses already on entries keep the old text. */
export const updatePrompt = async (
  id: string,
  input: z.infer<typeof updatePromptSchema>,
): Promise<ReturnType<typeof toApiPrompt>> => {
  using client = await smartClient();
  const row = await Update(PromptTable)
    .set({ text: input.text })
    .where(Op.eq(PromptTable.c.id, id))
    .returning(...PromptTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound("No such prompt");

  return toApiPrompt(row);
};

export const deletePrompt = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(PromptTable).where(Op.eq(PromptTable.c.id, id)).execute(client);
};
