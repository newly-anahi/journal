// Guards a tap's landing on Today: once, never under an open form or after
// Today was left, and a voice note never starting by itself.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useRouter } from "vue-router";

import { addOverlay } from "../../../ui-common/src/overlays";
import { holdWidgetTap, trackTaps } from "./useNotificationTap";
import { useTodayLanding } from "./useTodayLanding";

vi.mock("@journal/ui-common", () => import("../../../ui-common/src/overlays"));
vi.mock("vue-router", async () => {
  const { shallowRef } = await import("vue");
  const today = { name: "phone-day", params: { date: "2026-12-31" } };
  const currentRoute = shallowRef<object>(today);
  const push = async (to: { name: string }) => {
    currentRoute.value = to.name === "phone-home" ? { ...today } : to;
  };
  const router = { currentRoute, push };
  return { useRouter: () => router };
});
vi.mock("./useEvents", () => ({
  useEvents: () => ({ events: { value: [] } }),
}));
vi.mock("./useHabits", () => ({
  useHabits: () => ({ habits: { value: [] } }),
}));
vi.mock("./useNotifications", () => ({
  useNotifications: () => ({ notifications: { value: [] } }),
}));
vi.mock("./useTasks", () => ({
  useTasks: () => ({ tasks: { value: [] } }),
}));

const element = () => ({
  value: "Slept well",
  click: vi.fn(),
  focus: vi.fn(),
  scrollIntoView: vi.fn(),
  setSelectionRange: vi.fn(),
});

const parts = {
  addTodo: element(),
  diary: element(),
  record: element(),
};
const found: Record<string, ReturnType<typeof element>> = {
  ".phone-new-todo-row .add-row": parts.addTodo,
  ".phone-day-diary textarea.page": parts.diary,
  ".phone-day-diary .record button": parts.record,
};
const root = {
  querySelector: (selector: string) => found[selector] ?? null,
} as unknown as Element;

// Whether the new todo's form is on the page.
let isFormOpen = false;
const page = { querySelector: () => (isFormOpen ? {} : null) };

const goTo = async (name: string) => {
  await useRouter().push({ name });
  await settle();
};

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
};

let running = effectScope();

// Today's screen, shown once `isShown` says.
const open = (isShown = ref(true), date = "2026-12-31") => {
  running.run(() => {
    trackTaps();
    useTodayLanding({ date, isShown: () => isShown.value, root: () => root });
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 12));
  vi.stubGlobal("document", page);
  isFormOpen = false;
  running = effectScope();
});
afterEach(() => {
  running.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tap = async (place: string) => {
  holdWidgetTap({ place });
  await settle();
};

describe("a tap on a widget's button", () => {
  it("opens a new todo once, and again on the next tap", async () => {
    open();
    await tap("new-todo");
    await tap("new-todo");
    expect(parts.addTodo.click).toHaveBeenCalledTimes(2);

    // Back on Today later: nothing left to take.
    running.stop();
    running = effectScope();
    open();
    await settle();
    expect(parts.addTodo.click).toHaveBeenCalledTimes(2);
  });

  it("puts the cursor after what the diary holds", async () => {
    open();
    await tap("diary");

    expect(parts.diary.focus).toHaveBeenCalledTimes(1);
    expect(parts.diary.setSelectionRange).toHaveBeenCalledWith(10, 10);
  });

  it("focuses Record and never presses it", async () => {
    open();
    await tap("voice");

    expect(parts.record.focus).toHaveBeenCalledTimes(1);
    expect(parts.record.click).not.toHaveBeenCalled();
  });

  it("waits for an open form, then for the screen's parts", async () => {
    const isShown = ref(false);
    open(isShown);
    const form = addOverlay(() => {});

    await tap("new-todo");
    form.remove();
    await settle();
    expect(parts.addTodo.click).not.toHaveBeenCalled();

    isShown.value = true;
    await settle();
    expect(parts.addTodo.click).toHaveBeenCalledTimes(1);
  });

  it("comes from another tab to Today without dropping itself", async () => {
    open();
    await goTo("phone-week");
    await tap("new-todo");

    expect(parts.addTodo.click).toHaveBeenCalledTimes(1);
  });

  it("is dropped when Today is left while loading", async () => {
    const isShown = ref(false);
    open(isShown);
    await tap("new-todo");
    await goTo("phone-week");
    await goTo("phone-home");
    isShown.value = true;
    await settle();
    expect(parts.addTodo.click).not.toHaveBeenCalled();

    // A later tap, from another tab, works.
    await goTo("phone-lists");
    await tap("new-todo");
    expect(parts.addTodo.click).toHaveBeenCalledTimes(1);
  });

  it("adds nothing with the new todo's form already open", async () => {
    open();
    await goTo("phone-home");
    isFormOpen = true;
    const form = addOverlay(() => {});

    await tap("new-todo");
    isFormOpen = false;
    form.remove();
    await settle();

    expect(parts.addTodo.click).not.toHaveBeenCalled();
  });
});
