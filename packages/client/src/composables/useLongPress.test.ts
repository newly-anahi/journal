// A wrong rule marks a day nobody held, or opens one that was.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LONG_PRESS_MS, useLongPress } from "./useLongPress";

const at = (clientX: number) => ({ clientX, clientY: 0, button: 0 });

const pressable = (canHold = true) => {
  const hold = vi.fn();
  const press = vi.fn();
  const events = useLongPress({ canHold: () => canHold, hold, press });

  return { hold, press, events };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useLongPress", () => {
  it("presses on a short press", () => {
    const { hold, press, events } = pressable();

    events.onPointerDown(at(0));
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    events.onPointerUp();
    events.onClick();
    vi.advanceTimersByTime(LONG_PRESS_MS);

    expect(press).toHaveBeenCalledOnce();
    expect(hold).not.toHaveBeenCalled();
  });

  it("holds at the half second, and lifting doesn't press", () => {
    const { hold, press, events } = pressable();

    events.onPointerDown(at(0));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(hold).toHaveBeenCalledOnce();
    events.onPointerUp();
    events.onClick();

    expect(press).not.toHaveBeenCalled();
  });

  it("doesn't hold a finger that moved away", () => {
    const { hold, events } = pressable();

    events.onPointerDown(at(0));
    events.onPointerMove(at(30));
    vi.advanceTimersByTime(LONG_PRESS_MS);

    expect(hold).not.toHaveBeenCalled();
  });

  it("doesn't hold once a scroll cancels the pointer", () => {
    const { hold, events } = pressable();

    events.onPointerDown(at(0));
    events.onPointerCancel();
    vi.advanceTimersByTime(LONG_PRESS_MS);

    expect(hold).not.toHaveBeenCalled();
  });

  it("neither holds nor presses a day with nothing to hold", () => {
    const { hold, press, events } = pressable(false);

    events.onPointerDown(at(0));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    events.onPointerUp();
    events.onClick();

    expect(hold).not.toHaveBeenCalled();
    expect(press).not.toHaveBeenCalled();
  });
});
