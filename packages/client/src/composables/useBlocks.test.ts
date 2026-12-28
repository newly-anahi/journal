// Guards a save or a delete undone by a slower answer: the block goes, or comes
// back, with no error.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Block } from "../api";

const server = vi.hoisted(() => ({
  list: vi.fn(),
  // Each write the server got, in order.
  log: [] as string[],
}));

vi.mock("../api", () => ({
  api: {
    blocks: {
      list: server.list,
      save: async (id: string, body: object) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        server.log.push(`save ${id}`);

        return { ...body, id, number: 1 };
      },
      remove: async (id: string) => {
        server.log.push(`remove ${id}`);
      },
    },
  },
}));

const body = {
  name: "Dentist",
  block_date: "2026-12-24",
  time: "09:00",
  minutes: 60,
  notifies: true,
};
const stored = (id: string): Block => ({ ...body, id, number: 1 });

// A page load: the module's list starts over.
const openPage = async () => {
  vi.resetModules();
  const { useBlocks } = await import("./useBlocks");

  return useBlocks();
};

beforeEach(() => {
  server.list.mockReset();
  server.log = [];
});

describe("useBlocks", () => {
  it("keeps what was saved and deleted while the first load was out", async () => {
    let reply: (listed: Block[]) => void = () => {};
    server.list.mockImplementation(
      () => new Promise((resolve) => (reply = resolve)),
    );
    const { blocks, loadBlocks, saveBlock, removeBlock } = await openPage();
    const loading = loadBlocks();

    await saveBlock("new", body);
    await saveBlock("dropped", body);
    await removeBlock("dropped");
    // Answered from between the last two.
    reply([stored("old"), stored("dropped")]);
    await loading;

    expect(blocks.value.map((block) => block.id)).toEqual(["old", "new"]);
  });

  it("sends one block's save and delete in order", async () => {
    const { blocks, saveBlock, removeBlock } = await openPage();

    await Promise.all([saveBlock("a", body), removeBlock("a")]);

    expect(server.log).toEqual(["save a", "remove a"]);
    expect(blocks.value).toEqual([]);
  });
});
