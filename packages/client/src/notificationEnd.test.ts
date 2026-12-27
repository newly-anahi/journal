// A wrong length is saved with no error, and blocks the wrong time.
import { describe, expect, it } from "vitest";

import { endAfter, lengthBetween, movedEnd } from "./notificationEnd";

describe("lengthBetween", () => {
  it("counts to the end, past midnight too", () => {
    expect(lengthBetween("08:00", "08:30")).toBe(30);
    expect(lengthBetween("22:00", "01:00")).toBe(180);
    expect(lengthBetween("08:00", "07:59")).toBe(1439);
  });

  it("is 0 for an equal end, and null for none", () => {
    expect(lengthBetween("08:00", "08:00")).toBe(0);
    expect(lengthBetween("08:00", "")).toBeNull();
  });
});

describe("endAfter", () => {
  it("gives the end of a saved length", () => {
    expect(endAfter("08:00", 90)).toBe("09:30");
    expect(endAfter("23:30", 45)).toBe("00:15");
    expect(endAfter("00:00", 1439)).toBe("23:59");
    expect(endAfter("08:00", null)).toBe("");
  });
});

describe("movedEnd", () => {
  it("keeps the length when the start moves", () => {
    expect(movedEnd("09:30", "08:00", "23:00")).toBe("00:30");
    expect(movedEnd("01:00", "22:00", "09:00")).toBe("12:00");
    expect(movedEnd("", "08:00", "09:00")).toBe("");
  });
});
