// Guards what the phone has scheduled: a stale or missing write means a wrong or
// absent notification, and no sign of why.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type Ref } from "vue";

import {
  clearListed,
  notificationsAllowed,
  requestNotifications,
  scheduleListed,
  scheduleNameAlone,
} from "../shell";

const app = vi.hoisted(() => ({
  tasksLoaded: undefined as unknown as Ref<boolean>,
  habitsLoaded: undefined as unknown as Ref<boolean>,
  comeBack: async () => {},
}));

vi.mock("@journal/ui-common", async () => {
  const { ref } = await import("vue");
  return { usePersistedRef: (_key: string, value: string) => ref(value) };
});
vi.mock("../shell", () => ({
  reminderAvailable: true,
  clearListed: vi.fn(),
  exactAlarmsAllowed: vi.fn(),
  notificationsAllowed: vi.fn(),
  notificationsRefused: vi.fn(),
  openExactAlarmSetting: vi.fn(),
  openNotificationSettings: vi.fn(),
  requestNotifications: vi.fn(),
  scheduleListed: vi.fn(),
  scheduleNameAlone: vi.fn(),
}));
vi.mock("./useAppReturn", () => ({
  onAppReturn: (refresh: () => Promise<void>) => (app.comeBack = refresh),
}));
// The loads never finish: a test says when each list is in.
vi.mock("./useTasks", () => ({
  useTasks: () => ({
    tasks: ref([]),
    loaded: app.tasksLoaded,
    loadTasks: () => new Promise(() => {}),
  }),
}));
vi.mock("./useHabits", () => ({
  useHabits: () => ({
    habits: ref([]),
    loaded: app.habitsLoaded,
    loadHabits: () => new Promise(() => {}),
  }),
}));

const nameAlone = vi.mocked(scheduleNameAlone);
const listed = vi.mocked(scheduleListed);
const request = vi.mocked(requestNotifications);

const water = {
  time: "07:30",
  days: [1],
  on: true,
  name: "Water",
  minutes: null,
  todos: false,
  habitIds: [],
};
const todos = { ...water, name: "Morning", todos: true };

const settle = () => new Promise((resolve) => setTimeout(resolve));

// A page load: the module's state starts over.
const load = async () => {
  vi.resetModules();
  const module = await import("./useNotifications");
  effectScope().run(module.trackNotifications);
  await module.rewriteNameAlone();

  return module.useNotifications();
};

const haveLoaded = async () => {
  app.tasksLoaded.value = true;
  app.habitsLoaded.value = true;
  await settle();
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("localStorage", { getItem: () => null, removeItem: () => {} });
  app.tasksLoaded = ref(false);
  app.habitsLoaded = ref(false);
  vi.mocked(clearListed).mockResolvedValue();
  vi.mocked(notificationsAllowed).mockResolvedValue(true);
  request.mockResolvedValue(true);
});

describe("useNotifications", () => {
  it("schedules a change, and the last of two quick ones stays", async () => {
    const { saveNotification } = await load();
    // The first of the two is still in the shell when the second is made.
    let finish = () => {};
    nameAlone.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    saveNotification(water);
    await settle();
    expect(nameAlone.mock.lastCall?.[0]).toMatchObject([
      { schedule: { on: { hour: 7, minute: 30 } } },
    ]);

    saveNotification({ ...water, id: 1, time: "08:15" });
    await settle();
    finish();
    await settle();

    expect(nameAlone.mock.lastCall?.[0]).toMatchObject([
      { schedule: { on: { hour: 8, minute: 15 } } },
    ]);
  });

  it("asks Android when one is turned on, not on load or return", async () => {
    const { saveNotification } = await load();
    await haveLoaded();
    await saveNotification({ ...water, on: false });
    await app.comeBack();
    await settle();
    expect(request).not.toHaveBeenCalled();

    await saveNotification({ ...water, id: 1 });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("writes todos and habits only once both have loaded", async () => {
    const { saveNotification } = await load();
    await saveNotification(todos);

    app.tasksLoaded.value = true;
    await settle();
    expect(listed).not.toHaveBeenCalled();
    // What's scheduled stays meanwhile.
    expect(clearListed).not.toHaveBeenCalled();

    await haveLoaded();
    expect(listed).toHaveBeenCalled();
  });

  it("takes a changed one off at once, before the lists load", async () => {
    const { saveNotification } = await load();
    await saveNotification(todos);

    saveNotification({ ...todos, id: 1, on: false });

    expect(clearListed).toHaveBeenCalledWith(1);
    expect(listed).not.toHaveBeenCalled();
  });
});
