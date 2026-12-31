// Guards when the widgets' copy is written: never half loaded, and as soon as
// a tick or a hold shows.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, type Ref } from "vue";

import { trackWidgets } from "./useWidgets";

const app = vi.hoisted(() => ({
  save: vi.fn<(copy: string) => Promise<void>>(async () => {}),
  loaded: undefined as unknown as Ref<boolean>,
  held: undefined as unknown as Ref<string[]>,
  ticked: undefined as unknown as Ref<boolean>,
}));

vi.mock("../shell", () => ({
  widgetsAvailable: true,
  saveWidgetCopy: app.save,
}));
vi.mock("./useAppReturn", () => ({ onAppReturn: vi.fn() }));
vi.mock("./useHeld", () => ({ heldOn: () => app.held.value }));
vi.mock("./useEvents", async () => {
  const { ref } = await import("vue");
  const events = { events: ref([]), loaded: ref(true), loadEvents: vi.fn() };
  return { useEvents: () => events };
});
vi.mock("./useNotifications", async () => {
  const { ref } = await import("vue");
  const list = {
    notifications: ref([]),
    loaded: ref(true),
    loadNotifications: vi.fn(),
  };
  return { useNotifications: () => list };
});
vi.mock("./useHabits", async () => {
  const { ref } = await import("vue");
  const habit = {
    id: "h",
    text: "Read",
    times_per_week: 7,
    active: true,
    done_dates: [],
    weeks: [],
  };
  app.ticked = ref(false);
  const list = { habits: ref([habit]), loaded: ref(true), loadHabits: vi.fn() };
  return {
    useHabits: () => list,
    habitTicks: {
      get: () => (app.ticked.value ? true : undefined),
      errorOf: () => null,
    },
  };
});
vi.mock("./useTasks", async () => {
  const { ref } = await import("vue");
  app.loaded = ref(false);
  app.held = ref<string[]>([]);
  const list = {
    tasks: ref([]),
    loaded: app.loaded,
    loadTasks: vi.fn(),
    latestTask: (task: unknown) => task,
  };
  return { useTasks: () => list, taskChanges: { errorOf: () => null } };
});

let onChange = () => {};
const page = {
  visibilityState: "visible",
  addEventListener: (_: string, listener: () => void) => {
    onChange = listener;
  },
  removeEventListener: () => {},
};

const written = () => JSON.parse(app.save.mock.lastCall![0]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 31, 12));
  vi.stubGlobal("document", page);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("trackWidgets", () => {
  it("writes once all is in, on each change and as the app is left", async () => {
    const scope = effectScope();
    scope.run(trackWidgets);
    await nextTick();
    onChange();
    expect(app.save).not.toHaveBeenCalled();

    app.loaded.value = true;
    await nextTick();
    expect(written().days.at(0).habits).toEqual([
      { name: "Read", held: false },
    ]);

    app.held.value = ["h"];
    await nextTick();
    expect(written().days.at(0).habits).toEqual([{ name: "Read", held: true }]);

    app.ticked.value = true;
    await nextTick();
    expect(written().days.at(0).habits).toEqual([]);

    app.save.mockClear();
    page.visibilityState = "hidden";
    onChange();
    expect(app.save).toHaveBeenCalledTimes(1);
    scope.stop();
  });
});
