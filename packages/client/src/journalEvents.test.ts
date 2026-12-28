// Guards which days a repeating event is on: a wrong one shows, and rings,
// on a day it isn't, or says a taken time is free.
import { describe, expect, it } from "vitest";

import type { JournalEvent } from "./api";
import {
  eventStartsOn,
  firstDay,
  movedWeekdays,
  shiftDay,
  skipping,
  storedBody,
  toEventBody,
  untilBefore,
} from "./journalEvents";

type Repeat = JournalEvent["repeat"];

// A Thursday.
const START = "2026-12-24";

const event = (fields: Partial<JournalEvent> = {}): JournalEvent => ({
  id: "e",
  number: 1,
  name: "Dentist",
  description: null,
  location: null,
  start_date: START,
  end_date: null,
  time: "09:00",
  minutes: 60,
  notify_minutes: 0,
  repeat: null,
  until_date: null,
  skipped_dates: [],
  ...fields,
});

const every = (
  count: number,
  unit: "day" | "week" | "month" | "year",
  days: number[] | null = null,
): Repeat => ({ every: count, unit, days });

// The days from its start to `last` that it's on.
const startsBy = (own: JournalEvent, last: string): string[] => {
  const found: string[] = [];
  for (let date = own.start_date; date <= last; date = shiftDay(date, 1)) {
    if (eventStartsOn(own, date)) found.push(date);
  }

  return found;
};

describe("eventStartsOn", () => {
  it("is on one day when once", () => {
    expect(startsBy(event(), "2027-01-31")).toEqual([START]);
  });

  it("counts every third day from its start", () => {
    const own = event({ repeat: every(3, "day") });

    expect(startsBy(own, "2027-01-02")).toEqual([
      "2026-12-24",
      "2026-12-27",
      "2026-12-30",
      "2027-01-02",
    ]);
  });

  it("keeps its count across a clock change", () => {
    const own = event({
      start_date: "2027-03-12",
      repeat: every(2, "day"),
    });

    expect(startsBy(own, "2027-03-17")).toEqual([
      "2027-03-12",
      "2027-03-14",
      "2027-03-16",
    ]);
  });

  it("counts every second week from Sunday, not from its start", () => {
    const own = event({ repeat: every(2, "week", [4, 7]) });

    expect(startsBy(own, "2027-01-21")).toEqual([
      "2026-12-24",
      "2027-01-03",
      "2027-01-07",
      "2027-01-17",
      "2027-01-21",
    ]);
  });

  it("takes a shorter month's last day for the 31st, then the 31st", () => {
    const own = event({
      start_date: "2027-01-31",
      repeat: every(1, "month"),
    });

    expect(startsBy(own, "2027-05-01")).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
  });

  it("counts every third month", () => {
    const own = event({
      start_date: "2026-11-30",
      repeat: every(3, "month"),
    });

    expect(startsBy(own, "2027-06-01")).toEqual([
      "2026-11-30",
      "2027-02-28",
      "2027-05-30",
    ]);
  });

  it("takes February 28 for the 29th in a year without it", () => {
    const own = event({ start_date: "2028-02-29", repeat: every(1, "year") });

    expect(startsBy(own, "2032-03-01")).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("stops after its until_date, and leaves skipped days out", () => {
    const own = event({
      repeat: every(1, "day"),
      until_date: "2026-12-27",
      skipped_dates: ["2026-12-25"],
    });

    expect(startsBy(own, "2026-12-31")).toEqual([
      "2026-12-24",
      "2026-12-26",
      "2026-12-27",
    ]);
  });
});

describe("firstDay", () => {
  it("passes skipped days", () => {
    const own = event({
      repeat: every(1, "month"),
      skipped_dates: [START, "2027-01-24"],
    });

    expect(firstDay(own)).toBe("2027-02-24");
  });

  it("finds a later week's when the start's has passed", () => {
    // Mondays every second week, from a Thursday.
    expect(firstDay(event({ repeat: every(2, "week", [1]) }))).toBe(
      "2027-01-04",
    );
  });

  it("gives none when until_date comes first, or no weekday is picked", () => {
    const own = event({
      repeat: every(1, "week", [1]),
      until_date: "2026-12-27",
    });

    expect(firstDay(own)).toBeNull();
    expect(firstDay(event({ repeat: every(1, "week", []) }))).toBeNull();
  });

  it("leaves no day before the first one not skipped", () => {
    const own = event({
      repeat: every(1, "day"),
      skipped_dates: [START],
    });

    expect(untilBefore(own, "2026-12-25")).toBeNull();
    expect(untilBefore(own, "2026-12-26")).toBe("2026-12-25");
  });
});

describe("skipping", () => {
  it("leaves one more day out", () => {
    const own = event({
      repeat: every(1, "day"),
      skipped_dates: ["2026-12-25"],
    });

    expect(skipping(own, "2026-12-26")?.skipped_dates).toEqual([
      "2026-12-25",
      "2026-12-26",
    ]);
    // Sent twice, the server would refuse it.
    expect(skipping(own, "2026-12-25")?.skipped_dates).toEqual(["2026-12-25"]);
  });

  it("gives none once no day is left", () => {
    const own = event({
      repeat: every(1, "day"),
      until_date: "2026-12-25",
      skipped_dates: [START],
    });

    expect(skipping(own, "2026-12-25")).toBeNull();
  });
});

describe("movedWeekdays", () => {
  // From a Thursday to the Friday after.
  const move = { from: START, to: "2026-12-25", stored: null };

  it("follows the day where only its weekday was picked", () => {
    expect(movedWeekdays([4], move)).toEqual([5]);
    const daily = { ...move, stored: every(1, "day") };
    expect(movedWeekdays([4], daily)).toEqual([5]);
  });

  it("keeps picked days, and a stored weekly event's", () => {
    expect(movedWeekdays([2], move)).toEqual([2]);
    expect(movedWeekdays([2, 4], move)).toEqual([2, 4]);
    const weekly = { ...move, stored: every(1, "week", [4]) };
    expect(movedWeekdays([4], weekly)).toEqual([4]);
  });
});

describe("toEventBody", () => {
  const draft = {
    name: "Dentist",
    description: "",
    location: "",
    date: START,
    lastDate: START,
    allDay: false,
    time: "09:00",
    end: "10:00",
    unit: "never" as const,
    every: "1",
    days: [4],
    before: 0,
  };

  it("sends an untouched one back as it's stored", () => {
    const stored = event({
      description: "Floss",
      location: "Main St",
      notify_minutes: 20,
      repeat: every(3, "month"),
      until_date: "2027-06-24",
      skipped_dates: ["2027-03-24"],
    });
    const body = toEventBody(
      {
        ...draft,
        description: "Floss",
        location: "Main St",
        before: 20,
        unit: "month",
        every: "3",
      },
      stored,
    );

    expect(body).toEqual(storedBody(stored));
  });

  it("drops what a once one can't have", () => {
    const stored = event({
      repeat: every(1, "day"),
      until_date: "2027-06-24",
      skipped_dates: ["2027-01-24"],
    });

    expect(toEventBody({ ...draft, before: null }, stored)).toMatchObject({
      notify_minutes: null,
      repeat: null,
      until_date: null,
      skipped_dates: [],
    });
  });

  // Else it falls on no day, with nothing in the form to change.
  it("drops an end the new start is past", () => {
    const stored = event({
      repeat: every(1, "week", [4]),
      until_date: "2026-12-31",
    });
    const until = (date: string) =>
      toEventBody({ ...draft, unit: "week", date }, stored).until_date;

    expect(["2026-12-31", "2027-01-10"].map(until)).toEqual([
      "2026-12-31",
      null,
    ]);
  });

  it("gives weekdays to a weekly repeat alone", () => {
    expect(toEventBody({ ...draft, unit: "week" }).repeat).toEqual({
      every: 1,
      unit: "week",
      days: [4],
    });
    expect(toEventBody({ ...draft, unit: "year" }).repeat?.days).toBeNull();
  });

  it("has no time, ring or repeat on several all-day days", () => {
    const trip = { ...draft, allDay: true, lastDate: "2026-12-26" };

    expect(toEventBody(trip)).toMatchObject({
      end_date: "2026-12-26",
      time: null,
      minutes: null,
      notify_minutes: null,
    });
  });
});
