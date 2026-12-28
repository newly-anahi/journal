// Guards Today's line: one coming late pushes the day down under a finger.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp, effectScope, nextTick, ref } from "vue";

import { forgetMemory } from "../memory";
import { type Said, startVisit, useKeptLine } from "./useKeptLine";
import { pageKey } from "./usePage";

const LUNCH = { text: "Lunch", at: " at 1 PM" };
const NOTHING = { text: "Nothing more today" };

// Stopped after each test, as a screen left.
let scope = effectScope();

const open = (first: Said | null, { shown = true } = {}) => {
  const said = ref(first);
  const isShown = ref(shown);
  const hasFailed = ref(false);
  const line = scope.run(() =>
    useKeptLine("2026-12-24", () => said.value, {
      isShown: () => isShown.value,
      hasFailed: () => hasFailed.value,
    }),
  )!;

  return { said, isShown, hasFailed, line };
};

beforeEach(() => {
  scope = effectScope();
  startVisit();
});
afterEach(() => scope.stop());

describe("useKeptLine", () => {
  it("stays once there, and says when nothing is left", async () => {
    const screen = open(LUNCH);
    screen.said.value = null;
    await nextTick();

    expect(screen.line.value).toEqual(NOTHING);
    // Back on Today, the same visit.
    expect(open(null).line.value).toEqual(NOTHING);
  });

  it("doesn't come in later, but to say a failure", async () => {
    const screen = open(null);
    screen.said.value = LUNCH;
    await nextTick();
    expect(screen.line.value).toBeNull();

    screen.hasFailed.value = true;
    screen.said.value = { text: "Calendar didn't load" };
    await nextTick();
    expect(screen.line.value?.text).toBe("Calendar didn't load");
  });

  it("decides as the screen shows, not before", async () => {
    const screen = open(null, { shown: false });
    screen.said.value = LUNCH;
    screen.isShown.value = true;
    await nextTick();

    expect(screen.line.value).toEqual(LUNCH);
  });

  it.each([
    ["a new visit", startVisit],
    ["Lock", forgetMemory],
  ])("decides again on %s", async (_case, begin) => {
    const screen = open(LUNCH);
    screen.said.value = null;
    await nextTick();
    begin();
    await nextTick();

    expect(screen.line.value).toBeNull();
  });

  it("is settled by no page standing by", () => {
    const app = createApp({});
    app.provide(pageKey, { arrived: ref(false), name: null, setIn: () => {} });

    const standing = app.runWithContext(() => open(LUNCH));
    expect(standing.line.value).toEqual(LUNCH);
    // Nothing was kept of it: another screen of the day has none.
    expect(open(null).line.value).toBeNull();
  });
});
