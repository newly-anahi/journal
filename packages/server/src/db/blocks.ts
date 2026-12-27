import {
  BlockTable,
  Delete,
  Insert,
  Op,
  Select,
  smartClient,
} from "@journal/db";
import type { Block } from "@journal/db";
import { z } from "zod";

import { ciphertext } from "../ciphertext.js";
import { calendarDate, calendarDateToDateTime } from "../validators.js";
import { time, toColumnTime } from "./notifications.js";

export const saveBlockSchema = z.object({
  name: ciphertext,
  block_date: calendarDate,
  time,
  minutes: z.number().int().min(1).max(1439),
  notifies: z.boolean(),
});

const toApiBlock = (row: Block.t) => ({
  id: row.id,
  number: row.number,
  name: row.name,
  block_date: row.block_date.toISODate(),
  time: row.time.toFormat("HH:mm"),
  minutes: row.minutes,
  notifies: row.notifies,
});

type ApiBlock = ReturnType<typeof toApiBlock>;

/** Every block, by day and time, then `number`. */
export const listBlocks = async (): Promise<ApiBlock[]> => {
  using client = await smartClient();
  const rows = await Select(...BlockTable.star)
    .from(BlockTable)
    .orderBy(BlockTable.c.block_date, "asc")
    .orderBy(BlockTable.c.time, "asc")
    .orderBy(BlockTable.c.number, "asc")
    .many(client);

  return rows.map(toApiBlock);
};

/** Creates the block, or replaces the one with this id, `number` kept. */
export const saveBlock = async (
  id: string,
  input: z.infer<typeof saveBlockSchema>,
): Promise<ApiBlock> => {
  using client = await smartClient();
  const fields = {
    name: input.name,
    block_date: calendarDateToDateTime(input.block_date),
    time: toColumnTime(input.time),
    minutes: input.minutes,
    notifies: input.notifies,
  };

  const row = await Insert(BlockTable)
    .values({ id, ...fields })
    .onConflictDoUpdate([BlockTable.c.id], fields)
    .returning(...BlockTable.star)
    .one(client);

  return toApiBlock(row);
};

export const deleteBlock = async (id: string): Promise<void> => {
  using client = await smartClient();
  await Delete(BlockTable).where(Op.eq(BlockTable.c.id, id)).execute(client);
};
