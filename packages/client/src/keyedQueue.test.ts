// Guards the write order: a slow earlier save landing last would leave the
// server with a value the screen no longer shows, with no error.
import { describe, expect, it } from "vitest";
import { createKeyedQueue } from "./keyedQueue";

const deferred = () => {
  let resolve: () => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
};

describe("createKeyedQueue", () => {
  it("starts a write only when the one before it on that key is done", async () => {
    const inOrder = createKeyedQueue();
    const slow = deferred();
    const landed: string[] = [];

    const first = inOrder("day", async () => {
      await slow.promise;
      landed.push("first");
    });
    const second = inOrder("day", async () => {
      landed.push("second");
    });

    slow.resolve();
    await Promise.all([first, second]);

    expect(landed).toEqual(["first", "second"]);
  });

  it("runs the next write after a failed one", async () => {
    const inOrder = createKeyedQueue();
    const failing = deferred();
    const landed: string[] = [];

    const first = inOrder("day", () => failing.promise);
    const second = inOrder("day", async () => {
      landed.push("second");
    });

    failing.reject(new Error("offline"));

    await expect(first).rejects.toThrow("offline");
    await second;
    expect(landed).toEqual(["second"]);
  });

  it("does not hold one key behind another", async () => {
    const inOrder = createKeyedQueue();
    const stuck = deferred();
    const landed: string[] = [];

    inOrder("monday", () => stuck.promise);
    await inOrder("tuesday", async () => {
      landed.push("tuesday");
    });

    expect(landed).toEqual(["tuesday"]);
  });
});
