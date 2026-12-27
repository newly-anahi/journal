// Guards the view the Calendar tab opens on: a bad kept value would show none.
import { afterEach, describe, expect, it, vi } from "vitest";

// The package's entry loads `.vue` files, which these tests can't.
vi.mock(
  "@journal/ui-common",
  () => import("../../../ui-common/src/composables/usePersistedRef"),
);

// The kept value is read once, as the module loads.
const viewKept = async (kept: string | null) => {
  vi.stubGlobal("localStorage", {
    getItem: () => kept,
    setItem: () => {},
  });
  vi.resetModules();
  const { useCalendarView } = await import("./useCalendarView");

  return useCalendarView().view.value;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useCalendarView", () => {
  it.each([
    ["1", "1"],
    ["month", "month"],
    ["week", "3"],
    [null, "3"],
  ])("opens a kept %s as %s", async (kept, view) => {
    expect(await viewKept(kept)).toBe(view);
  });
});
