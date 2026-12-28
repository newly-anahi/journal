// Guards what is kept in memory: a deleted photo must not come back, and nothing
// asked for before a Lock may land after it.
import { expect, it, vi } from "vitest";

import { createEntryLists } from "./entryLists";
import { forgetMemory } from "./memory";

type Item = { id: string };

const listsOf = () => {
  const replies: Array<PromiseWithResolvers<Item[]>> = [];
  const load = vi.fn(() => {
    const reply = Promise.withResolvers<Item[]>();
    replies.push(reply);
    return reply.promise;
  });

  return { lists: createEntryLists<Item>(load), load, replies };
};

const ids = (items: Item[]) => items.map((item) => item.id);

it("doesn't bring back one deleted while the first load was out", async () => {
  const { lists, replies } = listsOf();
  const asked = lists.ask("entry");
  lists.add("entry", { id: "a" });
  lists.remove("entry", "a");

  replies[0]!.resolve([{ id: "a" }, { id: "b" }]);
  await asked;

  expect(ids(lists.listOf("entry"))).toEqual(["b"]);
});

it("doesn't bring back a deleted one from a later, older reply", async () => {
  const { lists, replies } = listsOf();
  const first = lists.ask("entry");
  replies[0]!.resolve([{ id: "a" }, { id: "b" }]);
  await first;
  lists.remove("entry", "a");

  const again = lists.ask("entry");
  replies[1]!.resolve([{ id: "a" }, { id: "b" }]);
  await again;

  expect(ids(lists.listOf("entry"))).toEqual(["b"]);
});

it("lands no first load asked for before a Lock", async () => {
  const { lists, replies } = listsOf();
  const asked = lists.ask("entry");

  forgetMemory();
  replies[0]!.resolve([{ id: "a" }]);

  await expect(asked).rejects.toThrow("locked");
  expect(lists.isLoaded("entry")).toBe(false);
  expect(lists.listOf("entry")).toEqual([]);
});

it("drops what it held, and a reload that was out, on a Lock", async () => {
  const { lists, replies } = listsOf();
  const first = lists.ask("entry");
  replies[0]!.resolve([{ id: "a" }]);
  await first;
  const again = lists.ask("entry");

  forgetMemory();
  replies[1]!.resolve([{ id: "a" }]);

  await expect(again).rejects.toThrow("locked");
  expect(lists.listOf("entry")).toEqual([]);
});

it("asks once while a request is out", async () => {
  const { lists, load, replies } = listsOf();
  const both = Promise.all([lists.ask("entry"), lists.ask("entry")]);
  replies[0]!.resolve([]);
  await both;

  expect(load).toHaveBeenCalledTimes(1);
});
