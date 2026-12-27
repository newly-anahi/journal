// Guards what the phone has scheduled: a stale or missing write means a wrong or
// absent notification, and no sign of why. And the move of the phone's own list,
// its only copy until the server has every one.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type Ref } from "vue";

import type { JournalNotification, NotificationFields } from "../notifications";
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
  loadHabits: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../api", () => ({
  api: {
    notification: { list: app.list, create: app.create, update: app.update },
  },
}));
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
    habits: ref([{ id: "run", active: true, done_dates: [], weeks: [] }]),
    loaded: app.habitsLoaded,
    loadHabits: app.loadHabits,
  }),
}));

const nameAlone = vi.mocked(scheduleNameAlone);
const listed = vi.mocked(scheduleListed);
const request = vi.mocked(requestNotifications);

const water: NotificationFields = {
  time: "07:30",
  days: [1],
  notifies: true,
  name: "Water",
  minutes: null,
  todos: false,
  habitIds: [],
};
const todos = { ...water, name: "Morning", todos: true };

// ============= The server and the phone =============

// The server's rows, and the number the next new one gets.
let rows = new Map<string, JournalNotification>();
let nextNumber = 1;
let storage = new Map<string, string>();

const store = async (id: string, fields: NotificationFields) => {
  const number = rows.get(id)?.number ?? nextNumber++;
  const saved = { ...fields, id, number };
  rows.set(id, saved);
  return saved;
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

// A page load: the module's state starts over.
const openPage = async () => {
  vi.resetModules();
  return import("./useNotifications");
};

// An unlocked one, as the layout mounts it.
const load = async () => {
  const module = await openPage();
  effectScope().run(module.trackNotifications);
  await module.rewriteNameAlone();
  await settle();

  return module.useNotifications();
};

const haveLoaded = async () => {
  app.tasksLoaded.value = true;
  app.habitsLoaded.value = true;
  await settle();
};

const expectNothingTouched = () => {
  expect(nameAlone).not.toHaveBeenCalled();
  expect(listed).not.toHaveBeenCalled();
  expect(clearListed).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.resetAllMocks();
  rows = new Map();
  nextNumber = 1;
  storage = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  app.tasksLoaded = ref(false);
  app.habitsLoaded = ref(false);
  app.loadHabits.mockImplementation(() => new Promise(() => {}));
  app.list.mockImplementation(async () => [...rows.values()]);
  app.create.mockImplementation(store);
  app.update.mockImplementation(async (id: string, changes: object) =>
    store(id, { ...rows.get(id)!, ...changes }),
  );
  vi.mocked(clearListed).mockResolvedValue();
  vi.mocked(notificationsAllowed).mockResolvedValue(true);
  request.mockResolvedValue(true);
});

describe("useNotifications", () => {
  it("schedules a change, and the last of two quick ones stays", async () => {
    const { createNotification, updateNotification } = await load();
    // The first of the two is still in the shell when the second is made.
    let finish = () => {};
    nameAlone.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    createNotification("water", water);
    await settle();
    expect(nameAlone.mock.lastCall?.[0]).toMatchObject([
      { schedule: { on: { hour: 7, minute: 30 } } },
    ]);

    updateNotification("water", { time: "08:15" });
    await settle();
    finish();
    await settle();

    expect(nameAlone.mock.lastCall?.[0]).toMatchObject([
      { schedule: { on: { hour: 8, minute: 15 } } },
    ]);
  });

  it("asks Android when one is turned on, not on load or return", async () => {
    const { createNotification, updateNotification } = await load();
    await haveLoaded();
    await createNotification("water", { ...water, notifies: false });
    await app.comeBack();
    await settle();
    expect(request).not.toHaveBeenCalled();

    await updateNotification("water", { notifies: true });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("writes todos and habits only once both have loaded", async () => {
    const { createNotification } = await load();
    await createNotification("todos", todos);

    app.tasksLoaded.value = true;
    await settle();
    expect(listed).not.toHaveBeenCalled();
    // What's scheduled stays meanwhile.
    expect(clearListed).not.toHaveBeenCalled();

    await haveLoaded();
    expect(listed).toHaveBeenCalled();
  });

  it("takes a changed one off at once, before the lists load", async () => {
    const { createNotification, updateNotification } = await load();
    await createNotification("todos", todos);

    await updateNotification("todos", { notifies: false });

    expect(clearListed).toHaveBeenCalledWith(1);
    expect(listed).not.toHaveBeenCalled();
  });

  it("changes neither the list nor the alarms when a save fails", async () => {
    const { notifications, createNotification, updateNotification } =
      await load();
    await createNotification("water", water);
    await settle();
    const before = notifications.value;
    nameAlone.mockClear();
    app.create.mockRejectedValue(new Error("offline"));
    app.update.mockRejectedValue(new Error("offline"));

    await expect(createNotification("new", water)).rejects.toThrow("offline");
    await expect(
      updateNotification("water", { notifies: false }),
    ).rejects.toThrow("offline");
    await settle();

    expect(notifications.value).toEqual(before);
    expect(nameAlone).not.toHaveBeenCalled();
    expect(clearListed).not.toHaveBeenCalled();
  });

  it("still plans from memory on a return with the server down", async () => {
    await load();
    await haveLoaded();
    listed.mockClear();
    app.list.mockRejectedValue(new Error("offline"));

    await expect(app.comeBack()).rejects.toThrow("offline");

    expect(listed).toHaveBeenCalled();
  });

  it("touches nothing on a page loaded while locked", async () => {
    const { rewriteNameAlone } = await openPage();

    await rewriteNameAlone();

    expectNothingTouched();
  });

  it("touches nothing when the list doesn't load", async () => {
    app.list.mockRejectedValue(new Error("offline"));
    app.tasksLoaded.value = true;
    app.habitsLoaded.value = true;

    await load();

    expectNothingTouched();
  });
});

describe("moving the phone's list", () => {
  const morning = {
    id: 1,
    time: "07:30",
    days: [1, 2, 3, 4, 5, 6, 7],
    on: true,
    name: "Morning",
    minutes: null,
    todos: true,
    habitIds: ["run", "gone"],
  };
  const plants = { ...morning, id: 2, name: "Plants", todos: false };
  const phoneList = JSON.stringify([
    { ...plants, habitIds: [] },
    { ...morning },
  ]);

  // The phone numbers 1 and 2 differ from what the server will give.
  beforeEach(() => {
    storage.set("notifications", phoneList);
    nextNumber = 40;
    app.tasksLoaded.value = true;
    app.loadHabits.mockImplementation(async () => {
      app.habitsLoaded.value = true;
    });
  });

  const expectMoved = () => {
    expect([...rows.values()]).toMatchObject([
      { number: 40, name: "Morning", habitIds: ["run"], notifies: true },
      { number: 41, name: "Plants", habitIds: [] },
    ]);
    expect(storage.has("notifications")).toBe(false);
    const alone = nameAlone.mock.lastCall![0].map((n) => n.id);
    expect(alone).toContain(4101);
    expect(alone.every((id) => Math.floor(id / 100) === 41)).toBe(true);
    const dated = listed.mock.lastCall![0];
    expect(dated.length).toBeGreaterThan(0);
    expect(dated.every((n) => Math.floor(n.id / 100) === 40)).toBe(true);
  };

  it("sends each with a uuid, then plans under the new numbers", async () => {
    await load();

    expectMoved();
    expect(app.create).toHaveBeenCalledTimes(2);
  });

  const offline = () => {
    throw new Error("offline");
  };
  // Saved, and the reply lost.
  const lostReply = async (id: string, fields: NotificationFields) => {
    await store(id, fields);
    return offline();
  };

  it.each([
    ["writing the ids", () => vi.spyOn(localStorage, "setItem")],
    ["loading the habits", () => app.loadHabits],
    ["the first send", () => app.create],
    ["removing the key", () => vi.spyOn(localStorage, "removeItem")],
    ["loading the list", () => app.list],
  ])("stopped at %s, moves each once when run again", async (_, step) => {
    const stopped = step();
    stopped.mockImplementationOnce(offline);

    await load();

    expectNothingTouched();
    await load();
    expectMoved();
  });

  it.each([
    ["before the second is saved", async () => offline()],
    ["after the second is saved", lostReply],
  ])("stopped %s, moves each once when run again", async (_, second) => {
    app.create.mockImplementationOnce(store).mockImplementationOnce(second);

    await load();

    expectNothingTouched();
    expect(storage.has("notifications")).toBe(true);
    await load();
    expectMoved();
  });

  it("leaves an unreadable key, and loads the list without it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    storage.set("notifications", "[{");

    const { loaded } = await load();

    expect(loaded.value).toBe(true);
    expect(storage.get("notifications")).toBe("[{");
    expect(app.create).not.toHaveBeenCalled();
  });

  it("only removes an empty one", async () => {
    storage.set("notifications", "[]");

    const { loaded } = await load();

    expect(loaded.value).toBe(true);
    expect(storage.has("notifications")).toBe(false);
    expect(app.create).not.toHaveBeenCalled();
  });
});
