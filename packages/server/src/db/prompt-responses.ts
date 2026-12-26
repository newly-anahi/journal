import {
  Delete,
  EntryTable,
  Insert,
  Op,
  PromptGroupTable,
  PromptResponseTable,
  RecordingTable,
  Select,
  smartClient,
  Update,
} from "@journal/db";
import type { PromptResponse } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { NotFound } from "../errors.js";
import { deleteStoredFiles } from "./recordings.js";

export const createPromptResponseSchema = z.object({
  prompt_text: ciphertext,
  prompt_group_id: z.uuid().optional(),
});

export const createPromptResponsesFromGroupSchema = z.object({
  group_id: z.uuid(),
});

export const updatePromptResponseSchema = z.object({
  response: ciphertext.nullable(),
});

const toApiPromptResponse = (row: PromptResponse.t) => ({
  id: row.id,
  entry_id: row.entry_id,
  prompt_text: row.prompt_text,
  response: row.response,
  prompt_group_id: row.prompt_group_id,
});

export const listPromptResponsesForEntry = async (
  entryId: string,
): Promise<Array<ReturnType<typeof toApiPromptResponse>>> => {
  using client = await smartClient();
  const rows = await Select(...PromptResponseTable.star)
    .from(PromptResponseTable)
    .where(Op.eq(PromptResponseTable.c.entry_id, entryId))
    .orderBy(PromptResponseTable.c.created_at, "asc")
    .orderBy(PromptResponseTable.c.id, "asc")
    .many(client);
  return rows.map(toApiPromptResponse);
};

/** Every response that has an answer, across entries. */
export const listAnsweredPromptResponses = async (): Promise<
  Array<{
    id: string;
    entry_id: string;
    prompt_text: string;
    response: string;
  }>
> => {
  using client = await smartClient();
  const rows = await Select(
    PromptResponseTable.c.id,
    PromptResponseTable.c.entry_id,
    PromptResponseTable.c.prompt_text,
    PromptResponseTable.c.response,
  )
    .from(PromptResponseTable)
    .where(Op.isNotNull(PromptResponseTable.c.response))
    .orderBy(PromptResponseTable.c.created_at, "asc")
    .orderBy(PromptResponseTable.c.id, "asc")
    .many(client);
  // Queried not null.
  return rows.map((row) => ({ ...row, response: row.response! }));
};

/** One prompt's response, typed onto the entry or filed under a set. A missing entry or set is a 404. */
export const createPromptResponse = async (
  entryId: string,
  input: z.infer<typeof createPromptResponseSchema>,
): Promise<ReturnType<typeof toApiPromptResponse>> => {
  using client = await smartClient();
  const groupId = input.prompt_group_id ?? null;

  // A set deleted after this check fails the insert's foreign key: a 404 too.
  if (groupId !== null) {
    const group = await Select(PromptGroupTable.c.id)
      .from(PromptGroupTable)
      .where(Op.eq(PromptGroupTable.c.id, groupId))
      .opt(client);
    if (group === undefined) throw new NotFound("No such prompt group");
  }

  const row = await Insert(PromptResponseTable)
    .values({
      entry_id: entryId,
      prompt_text: input.prompt_text,
      response: null,
      prompt_group_id: groupId,
    })
    .returning(...PromptResponseTable.star)
    .one(client);
  return toApiPromptResponse(row);
};

// One INSERT ... SELECT: the builder inserts one row per statement.
// clock_timestamp() gives each row its own created_at, in position order,
// because listPromptResponsesForEntry orders by it and now() would tie them.
const INSERT_GROUP_PROMPTS = `
  INSERT INTO prompt_response (entry_id, prompt_group_id, prompt_text, response, created_at)
  SELECT $1::uuid, $2::uuid, prompt.text, NULL, clock_timestamp()
  FROM prompt
  WHERE prompt.group_id = $2
  ORDER BY prompt.position
  RETURNING *
`;

/**
 * Snapshots the text of every prompt in the group onto the entry as one
 * unanswered response each. An entry that has responses from the group gets
 * those back, and nothing new. A missing entry or group is a 404.
 */
export const createPromptResponsesFromGroup = async (
  entryId: string,
  input: z.infer<typeof createPromptResponsesFromGroupSchema>,
): Promise<Array<ReturnType<typeof toApiPromptResponse>>> => {
  using client = await smartClient();

  const rows = await client.tx(async (tx) => {
    // Locked, so two adds of one set can't both insert it.
    const entry = await Select(EntryTable.c.id)
      .from(EntryTable)
      .where(Op.eq(EntryTable.c.id, entryId))
      .forUpdate()
      .opt(tx);
    // An empty group inserts nothing, so the inserts' foreign keys can't
    // report a missing entry or group: check both.
    if (entry === undefined) throw new NotFound("No such entry");

    const group = await Select(PromptGroupTable.c.id)
      .from(PromptGroupTable)
      .where(Op.eq(PromptGroupTable.c.id, input.group_id))
      .opt(tx);
    if (group === undefined) throw new NotFound("No such prompt group");

    const added = await Select(...PromptResponseTable.star)
      .from(PromptResponseTable)
      .where(Op.eq(PromptResponseTable.c.entry_id, entryId))
      .where(Op.eq(PromptResponseTable.c.prompt_group_id, input.group_id))
      .orderBy(PromptResponseTable.c.created_at, "asc")
      .orderBy(PromptResponseTable.c.id, "asc")
      .many(tx);
    if (added.length > 0) return added;

    const inserted = await tx.query<PromptResponse.t>(INSERT_GROUP_PROMPTS, [
      entryId,
      input.group_id,
    ]);
    return inserted.rows;
  });

  return rows.map(toApiPromptResponse);
};

export const updatePromptResponse = async (
  id: string,
  input: z.infer<typeof updatePromptResponseSchema>,
): Promise<ReturnType<typeof toApiPromptResponse>> => {
  using client = await smartClient();
  const row = await Update(PromptResponseTable)
    .set({ response: input.response })
    .where(Op.eq(PromptResponseTable.c.id, id))
    .returning(...PromptResponseTable.star)
    .opt(client);
  if (row === undefined) throw new NotFound();

  return toApiPromptResponse(row);
};

/**
 * Deletes the response with its recordings. A recording file that can't be
 * removed stays on disk (and in backups) as an orphan of ciphertext no row
 * points at; the delete still succeeds.
 */
export const deletePromptResponse = async (id: string): Promise<void> => {
  using client = await smartClient();

  // The recordings go first, in the same transaction, so their file keys come
  // from the statement that deletes the rows.
  const keys = await client.tx(async (tx) => {
    // Locks the response row: same reason as in deleteEntry
    await Select(PromptResponseTable.c.id)
      .from(PromptResponseTable)
      .where(Op.eq(PromptResponseTable.c.id, id))
      .forUpdate()
      .opt(tx);

    const recordings = await Delete(RecordingTable)
      .where(Op.eq(RecordingTable.c.prompt_response_id, id))
      .returning(RecordingTable.c.path)
      .many(tx);
    await Delete(PromptResponseTable)
      .where(Op.eq(PromptResponseTable.c.id, id))
      .execute(tx);

    return recordings.map((recording) => recording.path);
  });

  await deleteStoredFiles(keys);
};
