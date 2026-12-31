// Guards the phone's shared id space: a schedule left behind fires forever, and
// one written after Lock puts names on the lock screen.
import { LocalNotifications } from "@capacitor/local-notifications";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  hideListed,
  openCalendarEvent,
  removeWidgetCopy,
  saveWidgetCopy,
  scheduleNotifications,
} from "./shell";

const phone = vi.hoisted(() => ({
  scheduled: new Set<number>(),
  showing: new Set<number>(),
  openEvent: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => true,
    isPluginAvailable: () => true,
  },
  registerPlugin: () => ({
    open: phone.openEvent,
    save: phone.save,
    remove: phone.remove,
  }),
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
  it("takes every old schedule off with the first write", async () => {
    phone.scheduled = new Set(oldIds);

    await scheduleNotifications([]);

    expect([...phone.scheduled]).toEqual([]);
  });

  it("schedules a moved listed one over the one showing", async () => {
    phone.showing = new Set([112]);

    await scheduleNotifications([planned(112), planned(113)]);

    expect([...phone.scheduled]).toEqual([112, 113]);
  });

  it("gives an older showing one its extra only once it's gone", async () => {
    const weekly = { ...planned(101), extra: { kind: "notification" } };
    phone.scheduled = new Set([101]);
    phone.showing = new Set([101]);
    vi.mocked(LocalNotifications.getAll).mockResolvedValueOnce({
      notifications: [{ ...planned(101), isExactNotification: true }],
    });

    await scheduleNotifications([weekly]);
    expect(LocalNotifications.schedule).not.toHaveBeenCalled();

    phone.showing = new Set();
    await scheduleNotifications([weekly]);
    expect(LocalNotifications.schedule).toHaveBeenCalledExactlyOnceWith({
      notifications: [expect.objectContaining({ extra: weekly.extra })],
    });
  });

  it("cancels nothing when the new ones can't be scheduled", async () => {
    phone.scheduled = new Set([112]);
    vi.mocked(LocalNotifications.schedule).mockRejectedValueOnce(
      new Error("no room"),
    );

    const writing = scheduleNotifications([planned(212)]);
    await expect(writing).rejects.toThrow("no room");
    expect([...phone.scheduled]).toEqual([112]);

    await scheduleNotifications([]);
    expect([...phone.scheduled]).toEqual([]);
  });

  it("takes names off on Lock, and writes nothing after", async () => {
    phone.scheduled = new Set([101, 112]);
    phone.showing = new Set([102, 113]);

    const writing = scheduleNotifications([planned(101), planned(114)]);
    await hideListed();
    await writing;
    await scheduleNotifications([planned(115)]);

    expect([...phone.scheduled]).toEqual([101]);
    expect([...phone.showing]).toEqual([102]);
  });
});

describe("openCalendarEvent", () => {
  it("sends an all-day one's days as UTC midnights", async () => {
    await openCalendarEvent({
      id: 7,
      title: null,
      place: null,
      description: null,
      calendar: null,
      color: null,
      declined: false,
      allDay: true,
      start: "2026-12-24",
      end: "2026-12-26",
    });

    expect(phone.openEvent).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      begin: Date.UTC(2026, 11, 24),
      end: Date.UTC(2026, 11, 26),
    });
  });
});

// Last: Lock closes the widgets for the rest of the page.
describe("the widgets' copy", () => {
  it("is removed after a write on its way, and written no more", async () => {
    const calls: string[] = [];
    const written = Promise.withResolvers<void>();
    phone.save.mockImplementation(async ({ copy }: { copy: string }) => {
      await written.promise;
      calls.push(copy);
    });
    phone.remove.mockImplementation(async () => calls.push("removed"));

    const first = saveWidgetCopy("first");
    const second = saveWidgetCopy("second");
    const removed = removeWidgetCopy();
    written.resolve();
    await Promise.all([first, second, removed]);
    await saveWidgetCopy("after");

    // Those still waiting their turn are dropped too.
    expect(calls.at(-1)).toBe("removed");
    expect(calls).not.toContain("second");
    expect(calls).not.toContain("after");
  });
});
