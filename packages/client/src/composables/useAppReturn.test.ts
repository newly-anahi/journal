// Guards which day a return lands on: left on yesterday, ticks go to it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";

import { trackReturns } from "./useAppReturn";

const app = vi.hoisted(() => ({ replace: vi.fn(), overlay: false }));

vi.mock("vue-router", () => ({
  useRouter: () => ({ replace: app.replace }),
}));
vi.mock("@journal/ui-common", () => ({ hasOverlay: () => app.overlay }));
vi.mock("../connection", async () => {
  const { ref } = await import("vue");
  return { unreachable: ref(false) };
});
vi.mock("./useAuth", () => ({ useAuth: () => ({ loadStatus: vi.fn() }) }));
vi.mock("./useBlocks", () => ({
  useBlocks: () => ({ reloadBlocks: vi.fn() }),
}));
vi.mock("./useBucketList", () => ({
  useBucketList: () => ({ reloadBucketList: vi.fn() }),
}));
vi.mock("./useEntries", () => ({
  useEntries: () => ({ reloadEntries: vi.fn() }),
}));
vi.mock("./useHabits", () => ({
  useHabits: () => ({ reloadHabits: vi.fn() }),
}));
vi.mock("./useLessons", () => ({
  useLessons: () => ({ reloadLessons: vi.fn() }),
}));
vi.mock("./useNotes", () => ({
  useNotes: () => ({ reloadNotes: vi.fn() }),
}));
vi.mock("./useTasks", () => ({ useTasks: () => ({ reloadTasks: vi.fn() }) }));
vi.mock("./useWeekNotes", () => ({
  useWeekNotes: () => ({ reloadWeekNotes: vi.fn() }),
}));

const HOUR_MS = 60 * 60_000;

let onChange = async (): Promise<void> => {};
const page = {
  visibilityState: "visible",
  addEventListener: (_: string, listener: () => Promise<void>) => {
    onChange = listener;
  },
  removeEventListener: () => {},
};

const leaveFor = async (ms: number) => {
  page.visibilityState = "hidden";
  await onChange();
  vi.advanceTimersByTime(ms);
  page.visibilityState = "visible";
  await onChange();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 24, 23, 50));
  vi.stubGlobal("document", page);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("trackReturns", () => {
  it("moves to today after a short absence too, once the dialog closed", async () => {
    effectScope().run(trackReturns);

    app.overlay = true;
    await leaveFor(8 * HOUR_MS);
    expect(app.replace).not.toHaveBeenCalled();

    app.overlay = false;
    await leaveFor(60_000);
    expect(app.replace).toHaveBeenCalledExactlyOnceWith({ name: "phone-home" });
  });
});
