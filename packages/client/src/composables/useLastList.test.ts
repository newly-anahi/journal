// Guards the list the Lists tab opens: a bad or unreadable one shows none.
import { afterEach, describe, expect, it, vi } from "vitest";

// The package's entry loads `.vue` files, which these tests can't.
vi.mock(
  "@journal/ui-common",
  () => import("../../../ui-common/src/composables/usePersistedRef"),
);

// The kept value is read once, as the module loads.
const listKept = async (getItem: () => string | null) => {
  const setItem = () => {
    throw new Error("full");
  };
  vi.stubGlobal("localStorage", { getItem, setItem });
  vi.resetModules();
  const { useLastList } = await import("./useLastList");

  return useLastList().value;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useLastList", () => {
  it.each([
    ["habits", "habits"],
    ["lessons", "lessons"],
    ["gone", "todos"],
    [null, "todos"],
  ])("opens a kept %s as %s", async (kept, list) => {
    expect(await listKept(() => kept)).toBe(list);
  });

  it("opens todos where nothing can be stored", async () => {
    const list = await listKept(() => {
      throw new Error("blocked");
    });

    expect(list).toBe("todos");
  });
});
