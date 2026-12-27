import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { settings } from "@journal/common/node";

// Keys are `randomUUID()` output the server generates. Checking the shape
// again here keeps a bad key from ever becoming a path outside the root.
const KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Byte storage addressed by a server-generated key. */
export type Storage = {
  put: (key: string, bytes: Uint8Array) => Promise<void>;
  /** Resolves to undefined when no file has this key. */
  get: (key: string) => Promise<Uint8Array<ArrayBuffer> | undefined>;
  /** Deleting a key that has no file is not an error. */
  delete: (key: string) => Promise<void>;
};

export const createFilesystemStorage = (root: string): Storage => {
  const absoluteRoot = path.resolve(root);

  const pathFor = (key: string): string => {
    if (!KEY_PATTERN.test(key)) throw new Error("Invalid storage key");
    return path.join(absoluteRoot, key);
  };

  return {
    put: async (key, bytes) => {
      const file = pathFor(key);
      await mkdir(absoluteRoot, { recursive: true });
      // On disk before the row is, or a crash empties it.
      await writeFile(file, bytes, { flush: true });
    },

    get: async (key) => {
      try {
        return await readFile(pathFor(key));
      } catch (error) {
        if (isMissingFile(error)) return undefined;
        throw error;
      }
    },

    delete: async (key) => {
      await rm(pathFor(key), { force: true });
    },
  };
};

const isMissingFile = (error: unknown): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
};

export const storage: Storage = createFilesystemStorage(settings.storage.dir);

/** Removes each file, logging the ones that fail: the caller's delete never fails over a file. */
export const deleteStoredFiles = async (keys: string[]): Promise<void> => {
  const removals = keys.map((key) => storage.delete(key));
  const results = await Promise.allSettled(removals);

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(`Orphaned stored file ${keys.at(index)}`, result.reason);
    }
  });
};
