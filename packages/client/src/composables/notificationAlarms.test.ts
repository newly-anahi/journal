// The real list, planners and shell over a fake server and phone: a notification
// with no alarm left is silent, and nothing says so.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type Ref } from "vue";

import type { JournalNotification } from "../notifications";

type Alarm = { id: number; schedule?: { at?: Date; on?: object } };

const app = vi.hoisted(() => ({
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
    tasks: ref([]),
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
  app.habits = ref([habit("read")]);
  app.rows = new Map([["n", windDown]]);
  app.alarms = new Map();
  app.history = [];
  app.callsLeft = Infinity;
  // The phone holds no list of its own to move.
  vi.stubGlobal("localStorage", { getItem: () => null });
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
