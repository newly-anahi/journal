// Guards the stored files: a half-written one under its key would be backed up
// and served as if whole.
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFilesystemStorage } from "./storage";

const KEY = "0b7e3c1a-2f4d-4a6b-9c8d-1e2f3a4b5c6d";

const writes = vi.hoisted(() => ({ fails: false, names: [] as string[] }));

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();

  return {
    ...real,
    writeFile: async (file: string, bytes: Uint8Array) => {
      writes.names.push(path.basename(file));
      if (!writes.fails) return real.writeFile(file, bytes);

      await real.writeFile(file, bytes.subarray(0, 1));
      throw new Error("disk full");
    },
  };
});

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "storage-"));
  writes.fails = false;
  writes.names = [];
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("put", () => {
  it("writes under a name no key has, then keeps the key's alone", async () => {
    const storage = createFilesystemStorage(root);

    await storage.put(KEY, new Uint8Array([1, 2, 3]));

    expect(writes.names[0]).not.toBe(KEY);
    expect(await readdir(root)).toEqual([KEY]);
    expect(Array.from((await storage.get(KEY))!)).toEqual([1, 2, 3]);
  });

  it("leaves nothing behind when the write fails", async () => {
    writes.fails = true;

    const put = createFilesystemStorage(root).put(KEY, new Uint8Array([1, 2]));

    await expect(put).rejects.toThrow("disk full");
    expect(await readdir(root)).toEqual([]);
  });

  it("removes the temporary file when the rename fails", async () => {
    // A folder where the file goes can't be renamed over.
    await mkdir(path.join(root, KEY, "inside"), { recursive: true });

    const put = createFilesystemStorage(root).put(KEY, new Uint8Array([1]));

    await expect(put).rejects.toThrow();
    expect(await readdir(root)).toEqual([KEY]);
  });
});
