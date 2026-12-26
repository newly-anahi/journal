// Guards a page's name and day: a wrong one is stored with no error, and a lost
// reply read wrongly says a save worked that didn't.
import { describe, expect, it } from "vitest";

import { formatDisplayDate } from "./dates";
import { hasChange, pageChange } from "./pageOptions";

const OLD = "2026-12-20";
const NEW = "2026-12-22";

const dated = { name: formatDisplayDate(OLD), entry_date: OLD };
const named = { name: "Beach", entry_date: OLD };

describe("pageChange", () => {
  it("has a date for a name follow the day", () => {
    expect(pageChange(dated, dated.name, NEW)).toEqual({
      name: formatDisplayDate(NEW),
      entry_date: NEW,
    });
  });

  it("keeps a name the owner typed, then or now", () => {
    expect(pageChange(named, "Beach", NEW)).toEqual({ entry_date: NEW });
    expect(pageChange(dated, " Hike ", NEW)).toEqual({
      name: "Hike",
      entry_date: NEW,
    });
  });

  it("keeps the old name for a blank box", () => {
    expect(pageChange(named, " ", OLD)).toEqual({});
    expect(pageChange(dated, "", NEW).name).toBe(formatDisplayDate(NEW));
  });

  it("changes nothing when nothing changed", () => {
    expect(pageChange(named, "Beach", OLD)).toEqual({});
  });
});

describe("hasChange", () => {
  const change = { name: "Hike", entry_date: NEW };

  it("needs both the name and the day sent", () => {
    expect(hasChange({ name: "Hike", entry_date: NEW }, change)).toBe(true);
    expect(hasChange({ name: "Hike", entry_date: OLD }, change)).toBe(false);
    expect(hasChange({ name: "Beach", entry_date: NEW }, change)).toBe(false);
    expect(hasChange(undefined, change)).toBe(false);
  });

  it("looks only at what was sent", () => {
    expect(hasChange(named, { name: "Beach" })).toBe(true);
    expect(hasChange(named, { entry_date: NEW })).toBe(false);
  });
});
