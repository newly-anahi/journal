// Guards which day an event shows on: one a day out looks like any other.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import {
  eventsOn,
  eventTitle,
  missingCalendars,
  toPaddedMillis,
  withoutCopies,
} from "./calendarEvents";
import type { CalendarEvent, DeviceCalendar } from "./shell";

// West and east of UTC.
const WEST = "America/New_York";
const EAST = "Asia/Tokyo";

const details = {
  id: 1,
  place: null,
  description: null,
  calendar: "me",
  color: null,
  declined: false,
};

// Times as the phone in `zone` reads them.
const timed = (
  title: string,
  start: string,
  end: string,
  zone = WEST,
): CalendarEvent => ({
  ...details,
  title,
  allDay: false,
  start: DateTime.fromISO(start, { zone }).toMillis(),
  end: DateTime.fromISO(end, { zone }).toMillis(),
});

const allDay = (title: string, start: string, end: string): CalendarEvent => ({
  ...details,
  title,
  allDay: true,
  start,
  end,
});

const titlesOn = (events: CalendarEvent[], date: string, zone = WEST) =>
  eventsOn(events, date, zone).map((e) => e.title);

const daysWith = (event: CalendarEvent, days: string[], zone = WEST) =>
  days.filter((day) => eventsOn([event], day, zone).length > 0);

const WEEK = [
  "2026-12-23",
  "2026-12-24",
  "2026-12-25",
  "2026-12-26",
  "2026-12-27",
];

describe("eventsOn", () => {
  it.each([
    [
      "past midnight",
      "2026-12-24T23:00",
      "2026-12-25T01:00",
      ["2026-12-24", "2026-12-25"],
    ],
    [
      "ending at midnight",
      "2026-12-24T23:00",
      "2026-12-25T00:00",
      ["2026-12-24"],
    ],
    [
      "with no length at midnight",
      "2026-12-25T00:00",
      "2026-12-25T00:00",
      ["2026-12-25"],
    ],
    [
      "over several days",
      "2026-12-24T18:00",
      "2026-12-26T09:00",
      ["2026-12-24", "2026-12-25", "2026-12-26"],
    ],
  ])("holds a timed one %s", (_case, start, end, days) => {
    expect(daysWith(timed("e", start, end), WEEK)).toEqual(days);
  });

  // New York's days of 2027-03-14 and 2026-11-01 are 23 and 25 hours long.
  it.each([
    ["2027-03-14", "2027-03-15"],
    ["2026-11-01", "2026-11-02"],
  ])("ends %s at midnight through a clock change", (date, next) => {
    const late = timed("late", `${date}T23:30`, `${next}T00:00`);
    const early = timed("early", `${next}T00:00`, `${next}T00:30`);
    const events = [late, early];

    expect(titlesOn(events, date)).toEqual(["late"]);
    expect(titlesOn(events, next)).toEqual(["early"]);
  });

  it.each([WEST, EAST])("holds an all-day one on its dates in %s", (zone) => {
    const event = allDay("e", "2026-12-24", "2026-12-26");

    expect(daysWith(event, WEEK, zone)).toEqual(["2026-12-24", "2026-12-25"]);
  });

  it.each([
    [WEST, "2026-12-24"],
    [EAST, "2026-12-25"],
  ])("holds one instant on the day it is in %s", (zone, date) => {
    const event = timed("e", "2026-12-24T20:00", "2026-12-24T21:00", "utc");

    expect(daysWith(event, WEEK, zone)).toEqual([date]);
  });

  it("orders all-day first, then by start and title, without declined", () => {
    const events = [
      timed("b", "2026-12-24T10:00", "2026-12-24T11:00"),
      timed("c", "2026-12-24T09:00", "2026-12-24T11:00"),
      timed("a", "2026-12-24T10:00", "2026-12-24T11:00"),
      { ...allDay("no", "2026-12-24", "2026-12-25"), declined: true },
      allDay("holiday", "2026-12-24", "2026-12-25"),
    ];

    expect(titlesOn(events, "2026-12-24")).toEqual(["holiday", "c", "a", "b"]);
  });
});

describe("eventTitle", () => {
  it("names one with no title, so it isn't an empty box", () => {
    const titles = [null, " ", "Dentist"].map((title) =>
      eventTitle({ ...allDay("", "2026-12-24", "2026-12-25"), title }),
    );

    expect(titles).toEqual(["(No title)", "(No title)", "Dentist"]);
  });
});

describe("withoutCopies", () => {
  const holiday = (fields: Partial<CalendarEvent> = {}): CalendarEvent => {
    const event = allDay("Holiday", "2026-12-25", "2026-12-26");
    return { ...event, ...fields } as CalendarEvent;
  };
  const named = (name: string): DeviceCalendar => ({
    name,
    accountType: "com.google",
    visible: true,
    synced: true,
  });
  const APART = [named("me"), named("you")];

  const kept = (events: CalendarEvent[], calendars = APART) =>
    withoutCopies(events, calendars).map((e) => e.id);

  it("keeps one of an event two calendars hold", () => {
    const events = [
      holiday({ id: 1 }),
      holiday({ id: 2, calendar: "you", title: " Holiday " }),
    ];

    expect(kept(events)).toEqual([1]);
  });

  it("keeps both of two in one calendar", () => {
    const events = [holiday({ id: 1 }), holiday({ id: 2 })];

    expect(kept(events)).toEqual([1, 2]);
  });

  it("keeps as many as the calendar with most holds", () => {
    const events = [
      holiday({ id: 1 }),
      holiday({ id: 2 }),
      holiday({ id: 3, calendar: "you" }),
    ];

    expect(kept(events)).toEqual([1, 2]);
  });

  it("keeps one of two calendars under one name", () => {
    const events = [holiday({ id: 1 }), holiday({ id: 2 })];

    expect(kept(events, [named("me"), named("me")])).toEqual([1]);
  });

  it("never takes untitled ones for the same", () => {
    const events = [
      holiday({ id: 1, title: null }),
      holiday({ id: 2, title: null, calendar: "you" }),
      holiday({ id: 3, title: " " }),
      holiday({ id: 4, title: " ", calendar: "you" }),
    ];

    expect(kept(events)).toEqual([1, 2, 3, 4]);
  });

  it("keeps ones that differ in title, times or all day", () => {
    const at = "2026-12-25T09:00";
    const events = [
      holiday({ id: 1 }),
      holiday({ id: 2, calendar: "you", title: "Feast" }),
      holiday({ id: 3, calendar: "you", end: "2026-12-27" }),
      { ...timed("Holiday", at, "2026-12-25T10:00"), id: 4 },
      { ...timed("Holiday", at, "2026-12-25T11:00"), id: 5, calendar: "you" },
    ];

    expect(kept(events)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the one not declined, then the one with more said", () => {
    const declined = holiday({ id: 1, declined: true, place: "Hall" });
    const bare = holiday({ id: 2, calendar: "you", description: "" });
    const placed = holiday({ id: 3, calendar: "you", place: "Hall" });

    expect(kept([declined, bare])).toEqual([2]);
    expect(kept([holiday({ id: 1 }), placed])).toEqual([3]);
  });

  it("keeps the same one whatever order they're read in", () => {
    const events = [holiday({ id: 7, calendar: "you" }), holiday({ id: 9 })];

    expect(kept(events)).toEqual([9]);
    expect(kept([...events].reverse())).toEqual([9]);
  });
});

describe("toPaddedMillis", () => {
  it.each([WEST, EAST])("reaches a day past each end in %s", (zone) => {
    const range = { first: "2026-12-24", last: "2026-12-25" };

    const { from, to } = toPaddedMillis(range, zone);

    const at = (millis: number) =>
      DateTime.fromMillis(millis, { zone }).toISO({ includeOffset: false });
    expect(at(from)).toBe("2026-12-23T00:00:00.000");
    expect(at(to)).toBe("2026-12-27T00:00:00.000");
  });
});

describe("missingCalendars", () => {
  const google = (
    name: string | null,
    synced = true,
    visible = true,
  ): DeviceCalendar => ({
    name,
    accountType: "com.google",
    synced,
    visible,
  });
  const local: DeviceCalendar = {
    name: "Phone",
    accountType: "LOCAL",
    synced: false,
    visible: true,
  };

  it("says there's no Google calendar", () => {
    const none = ["No Google calendar on this phone"];

    expect(missingCalendars([])).toEqual(none);
    expect(missingCalendars([local])).toEqual(none);
  });

  it("says when every one is hidden", () => {
    const hidden = [google("Work", true, false), google("Home", false, false)];

    expect(missingCalendars(hidden)).toEqual([
      "Every Google calendar is hidden on this phone",
    ]);
  });

  it("names each shown one that isn't synced, and no hidden one", () => {
    const calendars = [
      google("Main"),
      google("Work", false),
      google("Old", false, false),
      google(null, false),
      local,
    ];

    expect(missingCalendars(calendars)).toEqual([
      "Work isn't synced to this phone",
      "A Google calendar isn't synced to this phone",
    ]);
  });

  it("says nothing with every shown one synced", () => {
    expect(missingCalendars([google("Main"), local])).toEqual([]);
  });
});
