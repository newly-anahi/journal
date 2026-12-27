// Guards the phone's shared id space: a schedule left behind fires forever, and
// one written after Lock puts names on the lock screen.
import { LocalNotifications } from "@capacitor/local-notifications";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearListed,
  hideListed,
  scheduleListed,
  scheduleNameAlone,
} from "./shell";

const phone = vi.hoisted(() => ({
  scheduled: new Set<number>(),
  showing: new Set<number>(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => true,
    isPluginAvailable: () => true,
  },
  registerPlugin: () => ({}),
}));
vi.mock("@capacitor/local-notifications", () => {
  const listed = (ids: Set<number>) => ({
    notifications: [...ids].map((id) => ({ id })),
  });

  return {
    LocalNotifications: {
      getPending: vi.fn(async () => listed(phone.scheduled)),
      getAll: vi.fn(async () => listed(phone.scheduled)),
      getDeliveredNotifications: vi.fn(async () => listed(phone.showing)),
      cancel: vi.fn(async (options: { notifications: { id: number }[] }) => {
        options.notifications.forEach(({ id }) => phone.scheduled.delete(id));
      }),
      schedule: vi.fn(async (options: { notifications: { id: number }[] }) => {
        options.notifications.forEach(({ id }) => phone.scheduled.add(id));
      }),
      removeDeliveredNotifications: vi.fn(
        async (options: { notifications: { id: number }[] }) => {
          options.notifications.forEach(({ id }) => phone.showing.delete(id));
        },
      ),
      createChannel: vi.fn(),
      checkExactNotificationSetting: vi.fn(async () => ({
        exact_alarm: "granted",
      })),
    },
  };
});

// An old list of todos had 1 to 8, an old reminder its id * 10 + weekday.
const oldIds = [
  ...[1, 2, 3, 4, 5, 6, 7, 8],
  ...Array.from({ length: 30 }, (_, reminder) =>
    [1, 2, 3, 4, 5, 6, 7].map((day) => (reminder + 1) * 10 + day),
  ).flat(),
];
const planned = (id: number) => ({ id, title: "", body: "" });

beforeEach(() => {
  phone.scheduled = new Set();
  phone.showing = new Set();
  vi.mocked(LocalNotifications.schedule).mockClear();
});

// Lock closes for good, so its test comes last.
describe("scheduled notifications", () => {
  it("takes every old schedule off with the first write of each kind", async () => {
    phone.scheduled = new Set(oldIds);

    await scheduleNameAlone([]);
    await scheduleListed([]);

    expect([...phone.scheduled]).toEqual([]);
  });

  it("leaves the other kind's alone", async () => {
    phone.scheduled = new Set([101, 112]);

    await scheduleNameAlone([]);
    expect([...phone.scheduled]).toEqual([112]);

    phone.scheduled = new Set([101, 112]);
    await scheduleListed([]);
    expect([...phone.scheduled]).toEqual([101]);
  });

  it("schedules a moved listed one over the one showing", async () => {
    phone.showing = new Set([112]);

    await scheduleListed([planned(112), planned(113)]);

    expect([...phone.scheduled]).toEqual([112, 113]);
  });

  it("cancels nothing when the new ones can't be scheduled", async () => {
    phone.scheduled = new Set([112]);
    vi.mocked(LocalNotifications.schedule).mockRejectedValueOnce(
      new Error("no room"),
    );

    await expect(scheduleListed([planned(212)])).rejects.toThrow("no room");
    expect([...phone.scheduled]).toEqual([112]);

    await scheduleListed([]);
    expect([...phone.scheduled]).toEqual([]);
  });

  it("clears one notification's listed ones only", async () => {
    phone.scheduled = new Set([101, 112, 212]);

    await clearListed(1);

    expect([...phone.scheduled]).toEqual([101, 212]);
  });

  it("takes names off on Lock, and writes none after", async () => {
    phone.scheduled = new Set([3, 101, 112]);
    phone.showing = new Set([4, 102, 113]);

    const writing = scheduleListed([planned(114)]);
    await hideListed();
    await writing;
    await scheduleListed([planned(115)]);

    expect([...phone.scheduled]).toEqual([101]);
    expect([...phone.showing]).toEqual([102]);
  });
});
