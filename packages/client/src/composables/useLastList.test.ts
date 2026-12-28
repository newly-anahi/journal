// Guards the list the Lists tab opens: a bad one shows none.
import { afterEach, describe, expect, it, vi } from "vitest";

// The package's entry loads `.vue` files, which these tests can't.
vi.mock(
  "@journal/ui-common",
  () => import("../../../ui-common/src/composables/usePersistedRef"),
);

// The kept value is read once, as the module loads.
const listKept = async (kept: string | null) => {
  vi.stubGlobal("localStorage", { getItem: () => kept, setItem: () => {} });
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
    expect(await listKept(kept)).toBe(list);
  });
});
