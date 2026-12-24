// Guards the daily reminder: a switch that reads "on" with nothing scheduled, or
// a stale time left scheduled, means no notification and no sign of why.
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelReminder,
  notificationsAllowed,
  requestNotifications,
  scheduleReminder,
} from "../shell";
import { restoreReminder, useReminder } from "./useReminder";

vi.mock("@journal/ui-common", async () => {
  const { ref } = await import("vue");
  return { usePersistedRef: (_key: string, value: string) => ref(value) };
});
vi.mock("../shell", () => ({
  cancelReminder: vi.fn(),
  notificationsAllowed: vi.fn(),
  requestNotifications: vi.fn(),
  scheduleReminder: vi.fn(),
}));

const schedule = vi.mocked(scheduleReminder);
const cancel = vi.mocked(cancelReminder);
const request = vi.mocked(requestNotifications);
const { enabled, time, blocked } = useReminder();

const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(async () => {
  enabled.value = false;
  time.value = "23:00";
  await settle();
  vi.resetAllMocks();
  request.mockResolvedValue(true);
});

describe("useReminder", () => {
  it("schedules when turned on and cancels when turned off", async () => {
    enabled.value = true;
    await settle();
    expect(schedule).toHaveBeenCalledWith(23, 0);

    enabled.value = false;
    await settle();
    expect(cancel).toHaveBeenCalled();
  });

  it("leaves the last of two quick changes scheduled", async () => {
    enabled.value = true;
    await settle();

    // The first of the two is still in the shell when the second is made.
    let finish = () => {};
    schedule.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    time.value = "07:30";
    await settle();
    time.value = "08:15";
    await settle();
    expect(schedule).toHaveBeenLastCalledWith(7, 30);

    finish();
    await settle();
    expect(schedule).toHaveBeenLastCalledWith(8, 15);
  });

  it("ignores a cleared time", () => {
    time.value = "";

    expect(time.value).toBe("23:00");
  });

  it("turns back off when notifications are denied", async () => {
    request.mockResolvedValue(false);

    enabled.value = true;
    await settle();

    expect(enabled.value).toBe(false);
    expect(blocked.value).toBe(true);
    expect(schedule).not.toHaveBeenCalled();
  });

  it("schedules again on start without prompting", async () => {
    enabled.value = true;
    await settle();
    vi.clearAllMocks();
    vi.mocked(notificationsAllowed).mockResolvedValue(true);

    restoreReminder();
    await settle();

    expect(schedule).toHaveBeenCalledWith(23, 0);
    expect(request).not.toHaveBeenCalled();
  });
});
