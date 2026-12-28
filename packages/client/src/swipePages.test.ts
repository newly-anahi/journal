// Guards which pages stand: a wrong one comes in under the finger, and a
// dropped one reopens at the top with its answers asked for again.
import { describe, expect, it } from "vitest";

import { swipeStep } from "./screenSwipe";
import {
  alone,
  emptyStrip,
  settle,
  shownPage,
  standBy,
  turnTo,
  type Beside,
  type Strip,
} from "./swipePages";

const TODAY = "2026-12-24";

type Address = { fullPath: string };
const page = (key: string, fullPath = `/${key}`) => ({
  key,
  address: { fullPath },
  name: null,
});
const open = (key: string) =>
  turnTo(emptyStrip<Address>(), page(key), 0, TODAY);
const beside = (previous: string, next: string): Beside<Address> => ({
  previous: page(previous),
  next: page(next),
});
// The pages standing, in the order made, each with its place from the shown one.
const standing = (strip: Strip<Address>) =>
  strip.pages.map((p) => [p.key, p.at - strip.at]);
const both = (strip: Strip<Address>, previous: string, next: string) =>
  standBy(
    standBy(strip, "previous", page(previous), TODAY),
    "next",
    page(next),
    TODAY,
  );

describe("turnTo", () => {
  it("keeps every page a swipe goes by, in the order made", () => {
    const strip = turnTo(both(open("2"), "1", "3"), page("3"), 1, TODAY);

    expect(standing(strip)).toEqual([
      ["2", -1],
      ["1", -2],
      ["3", 0],
    ]);
  });

  it("goes five pages for five quick swipes, making each not made", () => {
    let strip = both(open("0"), "-1", "1");
    ["1", "2", "3", "4", "5"].forEach((key) => {
      strip = turnTo(strip, page(key), 1, TODAY);
    });

    expect(shownPage(strip)?.key).toBe("5");
    expect(strip.pages.map((p) => p.at)).toEqual([0, -1, 1, 2, 3, 4, 5]);
    expect(standing(settle(strip, beside("4", "6"), TODAY))).toEqual([
      ["4", -1],
      ["5", 0],
    ]);
  });

  it("comes back to the page it left", () => {
    const first = both(open("2"), "1", "3");
    const there = turnTo(first, page("3"), 1, TODAY);
    const back = turnTo(there, page("2"), -1, TODAY);

    expect(shownPage(back)?.id).toBe(shownPage(first)?.id);
  });

  it("jumps to a page standing by, and to another alone", () => {
    const strip = both(open("2"), "1", "3");

    expect(shownPage(turnTo(strip, page("3"), 0, TODAY))?.at).toBe(1);
    expect(standing(turnTo(strip, page("9"), 0, TODAY))).toEqual([["9", 0]]);
  });

  it("keeps the page shown as its address changes, past midnight too", () => {
    const strip = open("2");
    const asked = turnTo(strip, page("2", "/2/questions"), 0, "2026-12-25");

    expect(shownPage(asked)).toMatchObject({
      id: shownPage(strip)?.id,
      address: { fullPath: "/2/questions" },
    });
  });

  it("makes again a page standing since another date", () => {
    const strip = both(open("2"), "1", "3");
    const turned = turnTo(strip, page("3"), 0, "2026-12-25");

    expect(standing(turned)).toEqual([["3", 0]]);
    expect(shownPage(turned)?.madeOn).toBe("2026-12-25");
  });
});

describe("standBy", () => {
  it("makes one page a side, and no second one", () => {
    const strip = both(open("2"), "1", "3");

    expect(standBy(strip, "next", page("3"), TODAY)).toBe(strip);
    expect(standing(standBy(strip, "next", page("4"), TODAY))).toEqual([
      ["2", 0],
      ["1", -1],
      ["4", 1],
    ]);
  });
});

describe("settle", () => {
  const strip = both(open("2"), "1", "3");

  it("changes nothing where the sides stand", () => {
    expect(settle(strip, beside("1", "3"), TODAY)).toBe(strip);
  });

  it.each<[string, Beside<Address>, string]>([
    ["no side", { previous: null, next: null }, TODAY],
    ["other sides", beside("8", "9"), TODAY],
    ["another date", beside("1", "3"), "2026-12-25"],
  ])("leaves the page shown alone with %s", (_case, sides, today) => {
    expect(standing(settle(strip, sides, today))).toEqual([["2", 0]]);
  });

  it("takes a side's new address", () => {
    const sides = { ...beside("1", "3"), next: page("3", "/3?from=week") };
    const settled = settle(strip, sides, TODAY);

    expect(settled.pages.at(-1)?.address.fullPath).toBe("/3?from=week");
  });

  it("is alone under a dialog", () => {
    expect(standing(alone(strip))).toEqual([["2", 0]]);
  });
});

// A 400 px screen, caught 280 px short of the page the last swipe turned to.
describe("a caught slide", () => {
  it.each([
    ["flicked on again", -60, -0.8, 1],
    ["flicked back", 60, 0.8, -1],
    ["let go nearer the page left", -20, 0, -1],
    ["let go nearer the page shown", -120, 0, 0],
    ["not moved", 0, 0, 0],
  ])("%s", (_case, dx, speed, step) => {
    expect(swipeStep(dx, speed, 400, 280)).toBe(step);
  });
});
