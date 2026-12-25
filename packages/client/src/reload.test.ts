import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";

import { createReload } from "./reload";

describe("createReload", () => {
  it("puts the fresh answer in the list", async () => {
    const list = ref(["old"]);
    await createReload(list, async () => ["new"])();

    expect(list.value).toEqual(["new"]);
  });

  it("loads again when the list changed during the load", async () => {
    const list = ref(["old"]);
    const load = vi
      .fn(async () => ["old", "added"])
      .mockImplementationOnce(async () => {
        list.value.push("added");
        return ["old"];
      });
    await createReload(list, load)();

    expect(load).toHaveBeenCalledTimes(2);
    expect(list.value).toEqual(["old", "added"]);
  });

  it("rejects a failed load and leaves the list", async () => {
    const list = ref(["old"]);
    const reload = createReload(list, () =>
      Promise.reject(new Error("offline")),
    );

    await expect(reload()).rejects.toThrow("offline");
    expect(list.value).toEqual(["old"]);
  });
});
