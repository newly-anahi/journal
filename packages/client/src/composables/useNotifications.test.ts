// Guards what the phone has scheduled: a stale or missing write means a wrong or
// absent notification, and no sign of why.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type Ref } from "vue";

import type { JournalNotification, NotificationFields } from "../notifications";
import {
  notificationsAllowed,
  requestNotifications,
  scheduleNotifications,
} from "../shell";

const app = vi.hoisted(() => ({
  inShell: true,
  tasksLoaded: undefined as unknown as Ref<boolean>,
  habitsLoaded: undefined as unknown as Ref<boolean>,
  comeBack: async () => {},
  loadHabits: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  listEvents: vi.fn(),
}));

vi.mock("../api", () => ({
  api: {
    notification: {
      list: app.list,
      create: app.create,
      update: app.update,
      remove: app.remove,
    },
    events: { list: app.listEvents },
  },
}));
vi.mock("../shell", () => ({
  get reminderAvailable() {
    return app.inShell;
  },
  exactAlarmsAllowed: vi.fn(),
  notificationsAllowed: vi.fn(),
  notificationsRefused: vi.fn(),
  openExactAlarmSetting: vi.fn(),
  openNotificationSettings: vi.fn(),
  requestNotifications: vi.fn(),
  scheduleNotifications: vi.fn(),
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
    habits: ref(
      ["run", "read"].map((id) => ({
        id,
        active: true,
        done_dates: [],
        weeks: [],
      })),
    ),
    loaded: app.habitsLoaded,
    loadHabits: app.loadHabits,
  }),
}));

const written = vi.mocked(scheduleNotifications);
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
  await settle();

  return module.useNotifications();
};

const haveLoaded = async () => {
  app.tasksLoaded.value = true;
  app.habitsLoaded.value = true;
  await settle();
};

const writtenNames = () => written.mock.lastCall?.[0].map((n) => n.title);

beforeEach(() => {
  vi.resetAllMocks();
  app.inShell = true;
  rows = new Map();
  nextNumber = 1;
  app.tasksLoaded = ref(false);
  app.habitsLoaded = ref(false);
  app.loadHabits.mockImplementation(() => new Promise(() => {}));
  app.list.mockImplementation(async () => [...rows.values()]);
  app.listEvents.mockResolvedValue([]);
  app.create.mockImplementation(store);
  app.update.mockImplementation(async (id: string, changes: object) =>
    store(id, { ...rows.get(id)!, ...changes }),
  );
  vi.mocked(notificationsAllowed).mockResolvedValue(true);
  request.mockResolvedValue(true);
});

describe("useNotifications", () => {
  it("keeps what was saved and deleted while the first load was out", async () => {
    let reply: (listed: JournalNotification[]) => void = () => {};
    app.list.mockImplementationOnce(
      () => new Promise((resolve) => (reply = resolve)),
    );
    const old = await store("old", water);
    const { createNotification, removeNotification, notifications } =
      await load();
    await haveLoaded();

    await createNotification("new", { ...water, name: "New" });
    await createNotification("dropped", water);
    const dropped = rows.get("dropped")!;
    await removeNotification("dropped");
    // Answered from between the two.
    reply([old, dropped]);
    await settle();

    expect(notifications.value.map((n) => n.id)).toEqual(["old", "new"]);
    expect(writtenNames()).toEqual(["Water", "New"]);
  });

  it("asks and writes nothing in a browser", async () => {
    app.inShell = false;
    const { createNotification, askToRing } = await load();

    await createNotification("water", water);
    await askToRing();
    await settle();

    expect(request).not.toHaveBeenCalled();
    expect(notificationsAllowed).not.toHaveBeenCalled();
  });

  it("writes nothing while the events don't load", async () => {
    app.listEvents.mockRejectedValue(new Error("down"));
    const { createNotification } = await load();
    await haveLoaded();

    await createNotification("water", water);
    await app.comeBack().catch(() => {});
    await settle();

    expect(written).not.toHaveBeenCalled();
  });

  it("plans the events still ahead with the notifications", async () => {
    const event = {
      id: "b",
      number: 1,
      name: "Dentist",
      habit_id: null,
      start_date: "2999-01-01",
      end_date: null,
      time: "09:00",
      minutes: 60,
      notifies: true,
      days: null,
      until_date: null,
    };
    app.listEvents.mockResolvedValue([event]);

    await load();
    await haveLoaded();

    expect(writtenNames()).toEqual(["Dentist"]);
  });

  it("schedules a change, and the last of two quick ones stays", async () => {
    const { createNotification, updateNotification } = await load();
    await haveLoaded();
    // The first of the two is still in the shell when the second is made.
    let finish = () => {};
    written.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    createNotification("water", water);
    await settle();
    expect(written.mock.lastCall?.[0]).toMatchObject([
      { schedule: { on: { hour: 7, minute: 30 } } },
    ]);

    updateNotification("water", { time: "08:15" });
    await settle();
    finish();
    await settle();

    expect(written.mock.lastCall?.[0]).toMatchObject([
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

  it("waits for the todos only when one that rings lists them", async () => {
    const { createNotification, updateNotification } = await load();
    app.habitsLoaded.value = true;
    await createNotification("water", water);
    await settle();
    expect(writtenNames()).toEqual(["Water"]);

    written.mockClear();
    await createNotification("todos", todos);
    await settle();
    expect(written).not.toHaveBeenCalled();

    await updateNotification("todos", { notifies: false });
    await settle();
    expect(writtenNames()).toEqual(["Water"]);
  });

  it("works a change out from the list as it is at its turn", async () => {
    const { createNotification, updateNotification } = await load();
    await createNotification("both", { ...water, habitIds: ["run", "read"] });
    // Each takes out one from what's there when it runs.
    const takeOut = (habitId: string) =>
      updateNotification("both", (current) => ({
        habitIds: current.habitIds.filter((id) => id !== habitId),
      }));

    await Promise.all([takeOut("run"), takeOut("read")]);

    expect(rows.get("both")!.habitIds).toEqual([]);
  });

  it("changes neither the list nor the alarms when a save fails", async () => {
    const { notifications, createNotification, updateNotification } =
      await load();
    await haveLoaded();
    await createNotification("water", water);
    await settle();
    const before = notifications.value;
    written.mockClear();
    app.create.mockRejectedValue(new Error("offline"));
    app.update.mockRejectedValue(new Error("offline"));

    await expect(createNotification("new", water)).rejects.toThrow("offline");
    await expect(
      updateNotification("water", { notifies: false }),
    ).rejects.toThrow("offline");
    await settle();

    expect(notifications.value).toEqual(before);
    expect(written).not.toHaveBeenCalled();
  });

  it("still plans from memory on a return with the server down", async () => {
    await load();
    await haveLoaded();
    written.mockClear();
    app.list.mockRejectedValue(new Error("offline"));

    await expect(app.comeBack()).rejects.toThrow("offline");

    expect(written).toHaveBeenCalled();
  });

  it("touches nothing when the list doesn't load", async () => {
    app.list.mockRejectedValue(new Error("offline"));
    app.tasksLoaded.value = true;
    app.habitsLoaded.value = true;

    await load();

    expect(written).not.toHaveBeenCalled();
  });
});
