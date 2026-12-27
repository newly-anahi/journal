import { randomUUID } from "node:crypto";

import {
  Delete,
  Insert,
  Op,
  PhotoTable,
  Select,
  smartClient,
} from "@journal/db";
import type { Photo } from "@journal/db";
import { DateTime } from "luxon";
import { z } from "zod";

import { Conflict, NotFound } from "../errors.js";
import { deleteStoredFiles, storage } from "../storage.js";
import { lockEntryShared } from "./entries.js";

export const uploadPhotoSchema = z.object({
  // The client's own, so a photo sent again is the same photo.
  id: z.uuid(),
  picked_at: z.iso.datetime(),
  photo: z.instanceof(File, { message: "Must be an uploaded file" }),
});

// `path` is the storage key, which stays server-side. JSON sends created_at
// as a string, so convert it for the inferred client type to match.
const toApiPhoto = (row: Photo.t) => ({
  id: row.id,
  entry_id: row.entry_id,
  created_at: row.created_at.toISO(),
});

export const listPhotosForEntry = async (
  entryId: string,
): Promise<Array<ReturnType<typeof toApiPhoto>>> => {
  using client = await smartClient();
  const rows = await Select(...PhotoTable.star)
    .from(PhotoTable)
    .where(Op.eq(PhotoTable.c.entry_id, entryId))
    .orderBy(PhotoTable.c.created_at, "asc")
    .orderBy(PhotoTable.c.id, "asc")
    .many(client);
  return rows.map(toApiPhoto);
};

/**
 * A missing entry is a 404. An `id` already stored for the same entry returns
 * that photo as it is; for another entry, it's a 409.
 */
export const createPhoto = async (
  entryId: string,
  input: z.infer<typeof uploadPhotoSchema>,
): Promise<ReturnType<typeof toApiPhoto>> => {
  using client = await smartClient();

  const pickedAt = DateTime.fromISO(input.picked_at, { zone: "utc" });

  const key = randomUUID();
  const bytes = new Uint8Array(await input.photo.arrayBuffer());

  try {
    // Inside: a half-written file is removed too.
    await storage.put(key, bytes);

    const row = await client.tx(async (tx) => {
      await lockEntryShared(tx, entryId);

      // The insert decides: a send still committing makes this one wait.
      const inserted = await Insert(PhotoTable)
        .values({
          id: input.id,
          entry_id: entryId,
          path: key,
          created_at: pickedAt,
        })
        .onConflictDoNothing([PhotoTable.c.id])
        .returning(...PhotoTable.star)
        .opt(tx);
      if (inserted !== undefined) return inserted;

      const stored = await Select(...PhotoTable.star)
        .from(PhotoTable)
        .where(Op.eq(PhotoTable.c.id, input.id))
        .one(tx);
      if (stored.entry_id !== entryId) {
        throw new Conflict("Another photo has this id");
      }

      return stored;
    });
    // A repeat: the stored row keeps its first file.
    if (row.path !== key) await deleteStoredFiles([key]);

    return toApiPhoto(row);
  } catch (error) {
    await deleteStoredFiles([key]);
    throw error;
  }
};

/** A missing row, or a row whose file is missing, is a 404. */
export const getPhotoImage = async (
  id: string,
): Promise<Uint8Array<ArrayBuffer>> => {
  using client = await smartClient();
  const row = await Select(PhotoTable.c.path)
    .from(PhotoTable)
    .where(Op.eq(PhotoTable.c.id, id))
    .opt(client);
  if (row === undefined) throw new NotFound();

  const bytes = await storage.get(row.path);
  if (bytes === undefined) throw new NotFound();

  return bytes;
};

/** Deletes the row, then its file. An unremovable file stays as an orphan. */
export const deletePhoto = async (id: string): Promise<void> => {
  using client = await smartClient();
  const rows = await Delete(PhotoTable)
    .where(Op.eq(PhotoTable.c.id, id))
    .returning(PhotoTable.c.path)
    .many(client);

  await deleteStoredFiles(rows.map((row) => row.path));
};
