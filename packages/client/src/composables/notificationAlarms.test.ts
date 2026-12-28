// The real list, planners and shell over a fake server and phone: a notification
// with no alarm left is silent, and nothing says so.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type Ref } from "vue";

import type { JournalEvent, Task } from "../api";
import type { JournalNotification } from "../notifications";

type Alarm = { id: number; schedule?: { at?: Date; on?: object } };

const app = vi.hoisted(() => ({
  tasks: undefined as unknown as Ref<Task[]>,
  events: [] as JournalEvent[],
  tasksLoaded: undefined as unknown as Ref<boolean>,
  habits: undefined as unknown as Ref<Array<{ id: string; active: boolean }>>,
  rows: new Map<string, JournalNotification>(),
  // The phone's alarms, and what was on it after each change.
  alarms: new Map<number, Alarm>(),
  history: [] as number[],
  // Plugin calls left before the app dies.
  callsLeft: Infinity,
}));

// One call to the plugin. A dead app's never returns.
const call = vi.hoisted(() => async <T>(run: () => T): Promise<T> => {
  await new Promise((resolve) => setTimeout(resolve));
  if (app.callsLeft <= 0) return new Promise<T>(() => {});
  app.callsLeft -= 1;

  return run();
});

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => true,
    isPluginAvailable: () => true,
  },
  registerPlugin: () => ({}),
}));
vi.mock("@capacitor/local-notifications", () => {
  const listed = () => ({ notifications: [...app.alarms.values()] });
  const granted = () => ({ display: "granted" });
  const change = (alarms: Alarm[], isAdded: boolean) => {
    for (const alarm of alarms) {
      if (isAdded) app.alarms.set(alarm.id, alarm);
      else app.alarms.delete(alarm.id);
    }
    app.history.push(app.alarms.size);
  };

  return {
    LocalNotifications: {
      checkPermissions: () => call(granted),
      requestPermissions: () => call(granted),
      checkExactNotificationSetting: () =>
        call(() => ({ exact_alarm: "granted" })),
      createChannel: () => call(() => {}),
      getPending: () => call(listed),
      getAll: () => call(listed),
      getDeliveredNotifications: () => call(() => ({ notifications: [] })),
      cancel: (options: { notifications: Alarm[] }) =>
        call(() => change(options.notifications, false)),
      schedule: (options: { notifications: Alarm[] }) =>
        call(() => change(options.notifications, true)),
    },
  };
});
vi.mock("../api", () => ({
  api: {
    events: { list: async () => app.events },
    notification: {
      list: async () => [...app.rows.values()],
      update: async (id: string, changes: object) => {
        const row = { ...app.rows.get(id)!, ...changes };
        app.rows.set(id, row);
        return row;
      },
    },
  },
}));
vi.mock("./useAppReturn", () => ({ onAppReturn: () => {} }));
vi.mock("./useTasks", () => ({
  useTasks: () => ({
    tasks: app.tasks,
    loaded: app.tasksLoaded,
    loadTasks: async () => {},
  }),
}));
vi.mock("./useHabits", () => ({
  useHabits: () => ({
    habits: app.habits,
    loaded: ref(true),
    loadHabits: async () => {},
  }),
}));

const habit = (id: string, active = true) => ({
  id,
  active,
  text: id,
  done_dates: [],
  weeks: [],
  times_per_week: 7,
});

const windDown: JournalNotification = {
  id: "n",
  number: 1,
  time: "23:59",
  days: [1, 2, 3, 4, 5, 6, 7],
  notifies: true,
  name: "Wind down",
  minutes: null,
  todos: false,
  habitIds: ["read"],
};

// Long enough for a write's calls to end.
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

// A page load: the list's and the shell's state start over.
const openPage = async () => {
  vi.resetModules();
  const { trackNotifications, useNotifications } =
    await import("./useNotifications");
  const shell = await import("../shell");
  effectScope().run(trackNotifications);
  await settle();

  return { ...useNotifications(), hideListed: shell.hideListed };
};

const alarms = () => [...app.alarms.values()];
const isWeekly = (alarm: Alarm) => alarm.schedule?.on !== undefined;

beforeEach(() => {
  app.tasksLoaded = ref(true);
  app.tasks = ref([]);
  app.events = [];
  app.habits = ref([habit("read")]);
  app.rows = new Map([["n", windDown]]);
  app.alarms = new Map();
  app.history = [];
  app.callsLeft = Infinity;
});

describe("a notification's alarms", () => {
  it("stay through Lock when its only habit is stopped", async () => {
    app.habits.value = [habit("read", false)];
    const { hideListed } = await openPage();

    await hideListed();

    expect(alarms()).toHaveLength(7);
    expect(alarms().every(isWeekly)).toBe(true);
  });

  it("stay through an edit with the todos not loaded", async () => {
    app.rows.set("n", { ...windDown, todos: true });
    await openPage();
    app.tasksLoaded.value = false;
    const { updateNotification } = await openPage();

    await updateNotification("n", { name: "Bed" });
    await settle();

    expect(alarms()).toHaveLength(14);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])(
    "stay when the app dies %i calls into an edit",
    async (calls) => {
      const { updateNotification } = await openPage();
      app.callsLeft = calls;

      await updateNotification("n", { name: "Bed" });
      await settle();

      expect(alarms().length).toBeGreaterThanOrEqual(14);
    },
  );

  it("turn weekly as its habit is stopped, with none missing", async () => {
    await openPage();
    app.history = [];

    app.habits.value = [habit("read", false)];
    await settle();

    expect(alarms()).toHaveLength(7);
    expect(alarms().every(isWeekly)).toBe(true);
    expect(Math.min(...app.history)).toBeGreaterThan(0);
  });
});

const post: Task = {
  id: "t",
  number: 1,
  text: "Post",
  done_date: null,
  planned_date: "2999-01-01",
  description: null,
  location: null,
  checklist: [],
  repeat: null,
  timing: { time: "09:00", minutes: 30, notify_minutes: 0 },
  created_at: "2026-12-24T10:00:00.000Z",
};

const dentist: JournalEvent = {
  id: "e",
  number: 1,
  name: "Dentist",
  description: null,
  location: null,
  start_date: "2999-01-01",
  end_date: null,
  time: "09:00",
  minutes: 60,
  notify_minutes: 0,
  repeat: null,
  until_date: null,
  skipped_dates: [],
};

const alarmIds = () => [...app.alarms.keys()].sort((a, b) => a - b);

describe("a todo's alarm", () => {
  beforeEach(() => {
    app.rows = new Map();
    app.tasks.value = [post];
  });

  it.each([
    ["ticked", [{ ...post, done_date: "2026-12-24" }]],
    ["deleted", []],
    ["timeless", [{ ...post, timing: null }]],
  ])("is gone once it's %s", async (_, tasks) => {
    await openPage();
    expect(alarmIds()).toEqual([170]);

    app.tasks.value = tasks;
    await settle();

    expect(alarmIds()).toEqual([]);
  });

  it("moves with the todo, leaving none on the old day", async () => {
    await openPage();

    app.tasks.value = [{ ...post, planned_date: "2999-01-02" }];
    await settle();

    expect(alarms().map((a) => [a.id, a.schedule?.at?.getDate()])).toEqual([
      [170, 2],
    ]);
  });

  it("is taken off by Lock, an own event's left", async () => {
    app.events = [dentist];
    const { hideListed } = await openPage();

    await hideListed();

    expect(alarmIds()).toEqual([100]);
  });
});

describe("the alarms the last version set", () => {
  it("end with each thing ringing once", async () => {
    app.events = [dentist];
    app.tasks.value = [post];
    app.rows.set("w", { ...windDown, id: "w", number: 2, habitIds: [] });
    // It set a once event's, a name's weekdays and a listed one's days.
    const weekdays = [1, 2, 3, 4, 5, 6, 7].map((day) => 200 + day);
    const old = [100, ...weekdays, 110, 137, 900];
    old.forEach((id) => app.alarms.set(id, { id }));

    await openPage();

    const isListed = (id: number) => id >= 110 && id < 138;
    expect(alarmIds().filter(isListed)).toHaveLength(14);
    expect(alarmIds().filter((id) => !isListed(id))).toEqual([
      100,
      170,
      ...weekdays,
    ]);
  });
});
