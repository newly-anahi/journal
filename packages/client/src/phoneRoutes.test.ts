// Guards which day opens and where Back goes: a wrong one shows no error.
import { describe, expect, it } from "vitest";

import { backStep, dayFromParam, litTab, type PhonePlace } from "./phoneRoutes";

const TODAY = "2026-12-24";

describe("dayFromParam", () => {
  it("opens today for a later day or no date", () => {
    const opened = ["2026-12-01", "2026-12-25", "2026-02-30", "soon"].map(
      (param) => dayFromParam(param, TODAY),
    );

    expect(opened).toEqual(["2026-12-01", TODAY, TODAY, TODAY]);
  });
});

describe("backStep", () => {
  const step = (place: PhonePlace, hasBefore = true) =>
    backStep(place, TODAY, hasBefore);

  it("returns from a set, to the question sets with nothing before", () => {
    expect(step({ name: "phone-set" })).toBe("previous");
    expect(step({ name: "phone-set" }, false)).toBe("questions");
  });

  it("returns from a notification, to the habits with nothing before", () => {
    expect(step({ name: "phone-notification" })).toBe("previous");
    expect(step({ name: "phone-notification" }, false)).toBe("habits");
  });

  it("returns from a note, to the notes with nothing before", () => {
    expect(step({ name: "phone-note" })).toBe("previous");
    expect(step({ name: "phone-note", from: "past" })).toBe("previous");
    expect(step({ name: "phone-note" }, false)).toBe("notes");
  });

  it("lights Lists on a note, and Past on one opened from there", () => {
    expect(litTab({ name: "phone-note" }, TODAY)).toBe("phone-lists");
    expect(litTab({ name: "phone-note", from: "past" }, TODAY)).toBe(
      "phone-past",
    );
  });

  it("returns from a question, Settings, and a day opened from a tab", () => {
    const question = { name: "phone-question", date: "2026-12-01" };
    const opened = { name: "phone-day", date: TODAY, from: "week" };

    expect(step(question)).toBe("previous");
    expect(step(question, false)).toBe("day");
    expect(step({ name: "phone-settings" })).toBe("previous");
    expect(step(opened)).toBe("previous");
    expect(step(opened, false)).toBe("today");
  });

  it("returns from a list a day opened, not from one a tab did", () => {
    const opened = { name: "phone-lists", from: "day" };

    expect(step(opened)).toBe("previous");
    expect(step(opened, false)).toBe("today");
    expect(step({ name: "phone-lists" })).toBe("today");
  });

  it("returns from a day another day opened", () => {
    // "On this day": Back goes to the day it was tapped on.
    const opened = { name: "phone-day", date: "2025-12-24", from: "day" };

    expect(step(opened)).toBe("previous");
    expect(step(opened, false)).toBe("today");
  });

  it("goes to today from a tab or another day, then leaves", () => {
    expect(step({ name: "phone-past" })).toBe("today");
    expect(step({ name: "phone-day", date: "2026-12-23" })).toBe("today");
    expect(step({ name: "phone-day", date: TODAY })).toBe("background");
  });
});

describe("litTab", () => {
  const lit = (date: string, from?: string) =>
    litTab({ name: "phone-day", date, from }, TODAY);

  it("lights Today on today, however it was reached", () => {
    expect([lit(TODAY), lit(TODAY, "past")]).toEqual([
      "phone-day",
      "phone-day",
    ]);
  });

  it("keeps the tab a day was opened from, arrows included", () => {
    // The arrows keep `from`, so another date is the same case.
    expect([lit("2026-12-03", "past"), lit("2026-12-04", "past")]).toEqual([
      "phone-past",
      "phone-past",
    ]);
    expect([lit("2026-12-21", "week"), lit("2026-12-22", "week")]).toEqual([
      "phone-week",
      "phone-week",
    ]);
  });

  it("lights Lists on a list a day opened", () => {
    expect(litTab({ name: "phone-lists", from: "day" }, TODAY)).toBe(
      "phone-lists",
    );
  });

  it("lights Lists on a set's page and a notification's", () => {
    expect(litTab({ name: "phone-set" }, TODAY)).toBe("phone-lists");
    expect(litTab({ name: "phone-notification" }, TODAY)).toBe("phone-lists");
  });

  it("lights none on a past day reached with the arrows from today", () => {
    expect(lit("2026-12-23")).toBeNull();
  });
});
