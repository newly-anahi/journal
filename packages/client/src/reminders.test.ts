// Guards what reaches the phone: a wrong weekday or a shared id means a
// reminder that fires on the wrong day or silently replaces another.
import { describe, expect, it } from "vitest";

import {
  ALL_DAYS,
  DEFAULT_REMINDERS,
  isStoredReminders,
  type Reminder,
  toNotifications,
} from "./reminders";

const water: Reminder = {
  id: 1,
  time: "07:05",
  text: "Water the plants",
  days: ALL_DAYS,
  on: true,
};

const weekdaysOf = (reminder: Reminder) => {
  return toNotifications([reminder]).map((n) => n.schedule?.on?.weekday);
};

describe("toNotifications", () => {
  it("counts weekdays from Sunday, as the plugin does", () => {
    expect(weekdaysOf({ ...water, days: [1, 6, 7] })).toEqual([2, 7, 1]);
  });

  it("schedules every day as one notification per weekday", () => {
    expect(weekdaysOf(water)).toEqual([2, 3, 4, 5, 6, 7, 1]);
  });

  it("keeps the text and the exact time", () => {
    const [notification] = toNotifications([water]);

    expect(notification?.title).toBe("Water the plants");
    expect(notification?.schedule?.on).toMatchObject({
      hour: 7,
      minute: 5,
      second: 0,
    });
  });

  it("leaves out the ones that are off", () => {
    expect(toNotifications([{ ...water, on: false }])).toEqual([]);
  });

  it("gives every notification its own id", () => {
    const list = [water, { ...water, id: 2 }];

    const ids = toNotifications(list).map((n) => n.id);

    expect(new Set(ids).size).toBe(14);
  });

  it("repeats a long text where expanding shows all of it", () => {
    const text = "Water the plants on the balcony and the one by the door";

    const [notification] = toNotifications([{ ...water, text }]);

    expect(notification?.largeBody).toBe(text);
  });
});

describe("isStoredReminders", () => {
  it("accepts the default list and an empty one", () => {
    expect(isStoredReminders(JSON.stringify(DEFAULT_REMINDERS))).toBe(true);
    expect(isStoredReminders("[]")).toBe(true);
  });

  it.each([
    ["not JSON", "on"],
    ["not a list", "{}"],
    ["a blank text", JSON.stringify([{ ...water, text: " " }])],
    ["no day", JSON.stringify([{ ...water, days: [] }])],
    ["a bad time", JSON.stringify([{ ...water, time: "" }])],
    ["a shared id", JSON.stringify([water, water])],
  ])("rejects %s", (_name, value) => {
    expect(isStoredReminders(value)).toBe(false);
  });
});
