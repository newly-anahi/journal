// Guards the reminders: one that reads "on" with nothing scheduled, or a stale
// list left scheduled, means no notification and no sign of why.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_REMINDERS, type Reminder } from "../reminders";
import {
  exactAlarmsAllowed,
  notificationsAllowed,
  openExactAlarmSetting,
  requestNotifications,
  scheduleReminders,
} from "../shell";
import {
  recheckExactAlarms,
  restoreReminders,
  useReminders,
} from "./useReminders";

vi.mock("@journal/ui-common", async () => {
  const { ref } = await import("vue");
  return { usePersistedRef: (_key: string, value: string) => ref(value) };
});
vi.mock("../shell", () => ({
  exactAlarmsAllowed: vi.fn(),
  notificationsAllowed: vi.fn(),
  openExactAlarmSetting: vi.fn(),
  requestNotifications: vi.fn(),
  scheduleReminders: vi.fn(),
}));

const schedule = vi.mocked(scheduleReminders);
const request = vi.mocked(requestNotifications);
const exact = vi.mocked(exactAlarmsAllowed);
const {
  reminders,
  anyOn,
  blocked,
  inexact,
  saveReminder,
  removeReminder,
  allowExactAlarms,
} = useReminders();

const water: Reminder = {
  id: 1,
  time: "07:30",
  text: "Water the plants",
  days: [1, 3],
  on: true,
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(async () => {
  for (const { id } of reminders.value) removeReminder(id);
  saveReminder({ ...DEFAULT_REMINDERS[0]!, id: undefined });
  await settle();
  vi.resetAllMocks();
  request.mockResolvedValue(true);
  exact.mockResolvedValue(true);
});

describe("useReminders", () => {
  it("schedules the list as it changes", async () => {
    saveReminder(water);
    await settle();
    expect(schedule).toHaveBeenLastCalledWith([water]);

    removeReminder(water.id);
    await settle();
    expect(schedule).toHaveBeenLastCalledWith([]);
  });

  it("numbers a new reminder after the others", async () => {
    saveReminder({ ...water, id: undefined });

    expect(reminders.value.map((r) => r.id)).toEqual([1, 2]);
  });

  it("leaves the last of two quick changes scheduled", async () => {
    // The first of the two is still in the shell when the second is made.
    let finish = () => {};
    schedule.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    saveReminder(water);
    await settle();
    saveReminder({ ...water, time: "08:15" });
    await settle();
    expect(schedule).toHaveBeenCalledTimes(1);

    finish();
    await settle();
    expect(schedule).toHaveBeenLastCalledWith([{ ...water, time: "08:15" }]);
  });

  it("turns reminders back off when notifications are denied", async () => {
    request.mockResolvedValue(false);

    saveReminder(water);
    await settle();

    expect(anyOn.value).toBe(false);
    expect(blocked.value).toBe(true);
    expect(schedule).toHaveBeenLastCalledWith([{ ...water, on: false }]);
    expect(schedule).toHaveBeenCalledTimes(1);
  });

  it("schedules again on start without prompting", async () => {
    saveReminder(water);
    await settle();
    vi.clearAllMocks();
    vi.mocked(notificationsAllowed).mockResolvedValue(true);

    restoreReminders();
    await settle();

    expect(schedule).toHaveBeenCalledWith([water]);
    expect(request).not.toHaveBeenCalled();
    expect(openExactAlarmSetting).not.toHaveBeenCalled();
  });

  it("schedules again once exact alarms are allowed", async () => {
    exact.mockResolvedValue(false);
    saveReminder(water);
    await settle();
    expect(inexact.value).toBe(true);
    vi.mocked(notificationsAllowed).mockResolvedValue(true);
    schedule.mockClear();

    recheckExactAlarms();
    await settle();
    expect(schedule).not.toHaveBeenCalled();

    exact.mockResolvedValue(true);
    await allowExactAlarms();
    await settle();

    expect(inexact.value).toBe(false);
    expect(schedule).toHaveBeenCalledTimes(1);
  });
});
