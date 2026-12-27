// Guards one form's save becoming two blocks, or a delete undone by a late save.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useBlockSave } from "./useBlockSave";
import { useBlocks } from "./useBlocks";

// What the server holds, and each write it got, in order.
const server = vi.hoisted(() => ({
  blocks: new Set<string>(),
  notifications: new Map<string, number[]>(),
  log: [] as string[],
  // A save that's stored, its reply lost.
  losesReply: false,
}));

vi.mock("../api", () => ({
  api: {
    blocks: {
      list: async () => [],
      save: async (id: string, body: object) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        server.blocks.add(id);
        server.log.push(`save ${id}`);
        if (server.losesReply) throw new Error("no reply");

        return { ...body, id, number: 1 };
      },
      remove: async (id: string) => {
        server.blocks.delete(id);
        server.log.push(`remove ${id}`);
      },
    },
  },
}));
vi.mock("./useNotifications", () => ({
  useNotifications: () => ({
    createNotification: async (id: string, fields: { days: number[] }) => {
      server.notifications.set(id, fields.days);
      if (server.losesReply) throw new Error("no reply");
    },
    removeNotification: async (id: string) => {
      server.notifications.delete(id);
    },
  }),
}));

// A Thursday.
const body = {
  name: "Dentist",
  block_date: "2026-12-24",
  time: "09:00",
  minutes: 60,
  notifies: true,
};

beforeEach(() => {
  server.blocks.clear();
  server.notifications.clear();
  server.log = [];
  server.losesReply = false;
});

describe("useBlockSave", () => {
  it("leaves only the weekly one when switched to it after a failure", async () => {
    const save = useBlockSave("a");
    server.losesReply = true;
    await expect(save("once", body)).rejects.toThrow("no reply");
    server.losesReply = false;

    await save("weekly", body);

    expect([...server.blocks]).toEqual([]);
    expect(server.notifications).toEqual(new Map([["a", [4]]]));
  });

  it("leaves only the one-off when switched back to it", async () => {
    const save = useBlockSave("b");
    server.losesReply = true;
    await expect(save("weekly", body)).rejects.toThrow("no reply");
    server.losesReply = false;

    await save("once", body);

    expect([...server.blocks]).toEqual(["b"]);
    expect([...server.notifications]).toEqual([]);
  });
});

describe("useBlocks", () => {
  it("sends one block's save and delete in order", async () => {
    const { blocks, saveBlock, removeBlock } = useBlocks();

    await Promise.all([saveBlock("c", body), removeBlock("c")]);

    expect(server.log).toEqual(["save c", "remove c"]);
    expect(blocks.value.map((block) => block.id)).not.toContain("c");
  });
});
