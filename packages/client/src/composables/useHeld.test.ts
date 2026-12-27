// Guards today's holds: a tick on another day's page must not end one.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readHeld } from "../heldRows";
import { endHold } from "./useHeld";

const TODAY = "2026-12-27";

// Before the import: the module reads what's kept as it loads.
const storage = vi.hoisted(() => {
  const kept = new Map([
    ["held-rows", '{"day":"2026-12-27","ids":["run","walk"]}'],
  ]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });

  return kept;
});

const held = () => readHeld(storage.get("held-rows") ?? null, TODAY);

beforeEach(() => vi.useFakeTimers({ now: new Date(`${TODAY}T12:00`) }));
afterEach(() => vi.useRealTimers());

describe("endHold", () => {
  it("ends a hold only on the day given", () => {
    endHold("run", "2026-12-26");
    expect(held()).toEqual(["run", "walk"]);

    endHold("run", TODAY);
    expect(held()).toEqual(["walk"]);
  });
});
