// Guards the calendar's columns: a thing left out, or on the wrong day or
// hour, makes a time look free when it isn't.
import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";

import type { JournalEvent } from "./api";
import {
  calendarDates,
  dayFromQuery,
  dayItems,
  eventColor,
  hourAt,
  nextTimed,
  timedTitle,
} from "./dayColumn";
import type { JournalNotification } from "./notifications";
import type { CalendarEvent } from "./shell";

const ZONE = "America/New_York";
// A Thursday.
const TODAY = "2026-12-24";

const timed = (
  title: string,
  start: string,
  end: string,
  zone = ZONE,
): CalendarEvent => ({
  id: 1,
  title,
  place: null,
  description: null,
  calendar: "me",
  color: null,
  declined: false,
  allDay: false,
  start: DateTime.fromISO(start, { zone }).toMillis(),
  end: DateTime.fromISO(end, { zone }).toMillis(),
});

const today = (title: string, start: string, end: string) =>
  timed(title, `${TODAY}T${start}`, `${TODAY}T${end}`);

const block = (
  time: string,
  minutes: number | null,
  days = [4],
): JournalNotification => ({
  id: "n",
  number: 1,
  name: "block",
  time,
  days,
  minutes,
  notifies: false,
  todos: false,
  habitIds: [],
});

const widths = (events: CalendarEvent[]) =>
  dayItems(TODAY, events, [], [], TODAY, ZONE).timed.map((item) => [
    timedTitle(item),
    item.lane,
    item.lanes,
  ]);

const hours = (
  date: string,
  events: CalendarEvent[],
  blocks: JournalNotification[] = [],
) =>
  dayItems(date, events, blocks, [], TODAY, ZONE).timed.map((item) => [
    item.start / 60,
    item.end / 60,
  ]);

describe("sharing the width", () => {
  it("splits it between two at the same time", () => {
    const events = [today("a", "09:00", "11:00"), today("b", "10:00", "11:00")];

    expect(widths(events)).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
    ]);
  });

  it("splits it among three", () => {
    const events = [
      today("a", "09:00", "11:00"),
      today("b", "09:00", "11:00"),
      today("c", "09:00", "11:00"),
    ];

    expect(widths(events).map(([, lane, lanes]) => [lane, lanes])).toEqual([
      [0, 3],
      [1, 3],
      [2, 3],
    ]);
  });

  it("shares along a chain, the ends in one lane", () => {
    const events = [
      today("a", "09:00", "11:00"),
      today("b", "10:00", "12:00"),
      today("c", "11:00", "13:00"),
      today("d", "13:00", "14:00"),
    ];

    expect(widths(events)).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
      ["c", 0, 2],
      ["d", 0, 1],
    ]);
  });

  it("draws a short one longer, sharing with what that covers", () => {
    const events = [
      today("short", "09:00", "09:10"),
      today("next", "09:30", "10:30"),
    ];

    const [short] = dayItems(TODAY, events, [], [], TODAY, ZONE).timed;

    expect([short!.end, short!.bottom]).toEqual([550, 585]);
    expect(widths(events)).toEqual([
      ["short", 0, 2],
      ["next", 1, 2],
    ]);
  });

  it("keeps a short one at the day's end inside it", () => {
    const events = [timed("late", `${TODAY}T23:50`, "2026-12-25T00:00")];

    const [late] = dayItems(TODAY, events, [], [], TODAY, ZONE).timed;

    expect([late!.top, late!.bottom]).toEqual([1395, 1440]);
  });
});

describe("across midnight", () => {
  const over = timed("over", `${TODAY}T23:00`, "2026-12-25T01:00");

  it("is on both days, cut at midnight", () => {
    expect(hours(TODAY, [over])).toEqual([[23, 24]]);
    expect(hours("2026-12-25", [over])).toEqual([[0, 1]]);
  });

  it("isn't on the next day when it ends at midnight", () => {
    const event = timed("e", `${TODAY}T23:00`, "2026-12-25T00:00");

    expect(hours("2026-12-25", [event])).toEqual([]);
  });

  it("puts one of 24 hours or more with the all-day ones", () => {
    const event = timed("long", `${TODAY}T12:00`, "2026-12-25T12:00");

    const days = [TODAY, "2026-12-25"].map((date) =>
      dayItems(date, [event], [], [], TODAY, ZONE),
    );

    expect(days.map((d) => [d.allDay.length, d.timed.length])).toEqual([
      [1, 0],
      [1, 0],
    ]);
  });
});

describe("blocked time", () => {
  it("is on its weekdays, not on a day gone", () => {
    const blocks = [block("09:00", 60)];

    expect(hours(TODAY, [], blocks)).toEqual([[9, 10]]);
    expect(hours("2026-12-31", [], blocks)).toEqual([[9, 10]]);
    expect(hours("2026-12-25", [], blocks)).toEqual([]);
    expect(hours("2026-12-17", [], blocks)).toEqual([]);
  });

  it("runs into the next day, from a day gone too", () => {
    expect(hours("2026-12-25", [], [block("23:00", 120)])).toEqual([[0, 1]]);
    // Wednesday's, into today.
    expect(hours(TODAY, [], [block("23:00", 120, [3])])).toEqual([[0, 1]]);
  });

  it("leaves out a notification with no length", () => {
    expect(hours(TODAY, [], [block("09:00", null)])).toEqual([]);
  });
});

describe("the days the clock changes", () => {
  // New York's days of 2027-03-14 and 2026-11-01 are 23 and 25 hours long.
  it.each(["2027-03-14", "2026-11-01"])("places by the clock on %s", (date) => {
    const event = timed("e", `${date}T09:00`, `${date}T10:00`);
    const late = timed("late", `${date}T23:00`, `${date}T23:59`);

    expect(hours(date, [event, late])).toEqual([
      [9, 10],
      [23, 23 + 59 / 60],
    ]);
  });

  it("keeps the length of one the clock went back under", () => {
    // 01:30 before the change to 01:10 after it, 40 minutes.
    const event = {
      ...timed("e", "2026-11-01T01:30-04:00", "2026-11-01T01:10-05:00"),
    };

    expect(hours("2026-11-01", [event])).toEqual([[1.5, 1.5 + 40 / 60]]);
  });
});

describe("the calendar's days", () => {
  it("reaches a year each way", () => {
    const dates = calendarDates(TODAY);

    expect([dates.length, dates.at(0), dates[365], dates.at(-1)]).toEqual([
      731,
      "2025-12-24",
      TODAY,
      "2027-12-24",
    ]);
  });

  it("opens the day in the address, else today", () => {
    const opened = [
      "2027-12-24",
      "2027-12-25",
      "2025-12-23",
      "2026-02-30",
      "soon",
      undefined,
    ].map((param) => dayFromQuery(param, TODAY));

    expect(opened).toEqual(["2027-12-24", TODAY, TODAY, TODAY, TODAY, TODAY]);
  });
});

describe("nextTimed", () => {
  // 12:00
  const NOON = 12 * 60;
  const at = (title: string, start: string, end: string) => {
    return timed(title, `${TODAY}T${start}`, `${TODAY}T${end}`);
  };
  const block = (name: string, time: string): JournalNotification => ({
    id: name,
    number: 1,
    name,
    time,
    minutes: 30,
    days: [4, 5],
    notifies: false,
    todos: false,
    habitIds: [],
  });
  const next = (
    events: CalendarEvent[],
    blocks: JournalNotification[] = [],
    now = NOON,
  ) => nextTimed(TODAY, now, events, blocks, [], ZONE);

  it("takes the soonest of events and blocks", () => {
    const events = [at("dentist", "13:30", "14:00")];

    expect(next(events, [block("gym", "15:00")])).toEqual({
      start: 13 * 60 + 30,
      title: "dentist",
    });
    expect(next(events, [block("lunch", "12:30")])?.title).toBe("lunch");
  });

  it("skips one going on, and one at this very minute", () => {
    const events = [
      at("going on", "11:00", "13:00"),
      at("now", "12:00", "13:00"),
      at("later", "12:01", "13:00"),
    ];

    expect(next(events)?.title).toBe("later");
  });

  it("gives nothing when only tomorrow's and all-day ones are left", () => {
    const after = timed("after", "2026-12-25T00:30", "2026-12-25T01:00");
    const allDay: CalendarEvent = {
      ...after,
      allDay: true,
      start: TODAY,
      end: "2026-12-25",
    };
    const events = [at("gone", "09:00", "10:00"), after, allDay];

    expect(next(events, [block("early", "08:00")])).toBeUndefined();
  });

  it("takes a late one, and one a day or longer", () => {
    const late = [block("late", "23:30"), block("later", "23:50")];
    const trip = timed("trip", `${TODAY}T18:00`, "2026-12-26T09:00");

    expect(next([], late)?.title).toBe("late");
    expect(next([trip], late)?.start).toBe(18 * 60);
  });
});

describe("one-off events", () => {
  const once = (
    start_date: string,
    time: string,
    minutes = 60,
    name = "dentist",
  ): JournalEvent => ({
    id: name,
    number: 1,
    name,
    start_date,
    time,
    minutes,
    notifies: true,
    habit_id: null,
    end_date: null,
    days: null,
    until_date: null,
  });
  const drawn = (date: string, blocks: JournalEvent[]) =>
    dayItems(date, [], [], blocks, TODAY, ZONE).timed.map((item) => [
      timedTitle(item),
      item.start / 60,
      item.end / 60,
    ]);

  it("is on its own day, a day gone too", () => {
    const blocks = [once("2026-12-17", "09:00")];

    expect(drawn("2026-12-17", blocks)).toEqual([["dentist", 9, 10]]);
    expect(drawn("2026-12-24", blocks)).toEqual([]);
  });

  it("is on both days across midnight", () => {
    const blocks = [once(TODAY, "23:00", 120)];

    expect(drawn(TODAY, blocks)).toEqual([["dentist", 23, 24]]);
    expect(drawn("2026-12-25", blocks)).toEqual([["dentist", 0, 1]]);
  });

  it("keeps its time on the clock the day that changes", () => {
    const blocks = [once("2027-03-14", "09:00")];

    expect(drawn("2027-03-14", blocks)).toEqual([["dentist", 9, 10]]);
  });

  it("is next when it starts first, and not once started", () => {
    const events = [today("call", "15:00", "16:00")];
    const blocks = [once(TODAY, "13:00")];
    const next = (now: number) =>
      nextTimed(TODAY, now * 60, events, [], blocks, ZONE)?.title;

    expect(next(12)).toBe("dentist");
    expect(next(13)).toBe("call");
  });
});

describe("the smallest box", () => {
  it("is as long as asked, and ends by midnight", () => {
    const events = [today("late", "23:50", "23:55")];
    const [late] = dayItems(TODAY, events, [], [], TODAY, ZONE, 75).timed;

    expect([late!.top, late!.bottom]).toEqual([24 * 60 - 75, 24 * 60]);
  });
});

describe("hourAt", () => {
  it("gives the hour under a point, inside the day", () => {
    const offsets = [-1, 0, 63, 64, 1535, 1536];

    expect(offsets.map((offset) => hourAt(offset, 1536))).toEqual([
      0, 0, 0, 1, 23, 23,
    ]);
  });
});

describe("eventColor", () => {
  it("takes #RRGGBB and nothing else", () => {
    const colors = ["#A1b2C3", "red", "#fff", "url(x)", null].map(eventColor);

    expect(colors).toEqual([
      "#A1b2C3",
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
