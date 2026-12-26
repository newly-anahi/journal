import { getCurrentScope, onScopeDispose } from "vue";

export const LONG_PRESS_MS = 500;
// A finger that moved this far is no longer holding.
const MOVE_LIMIT_PX = 10;

type Point = { clientX: number; clientY: number };

/**
 * Tells a press on one button from a long one, through the button's pointer and
 * click events. A long press never also presses.
 */
export function useLongPress(on: {
  /** Whether a long press does anything. */
  canHold: () => boolean;
  hold: () => void;
  press: () => void;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: Point = { clientX: 0, clientY: 0 };
  // The click that ends a long press is swallowed.
  let held = false;

  const cancel = (): void => clearTimeout(timer);

  function onPointerDown(e: Point & { button: number }) {
    cancel();
    held = false;
    if (e.button !== 0) return;

    start = { clientX: e.clientX, clientY: e.clientY };
    timer = setTimeout(() => {
      held = true;
      if (on.canHold()) on.hold();
    }, LONG_PRESS_MS);
  }

  function onPointerMove(e: Point) {
    const moved = Math.hypot(
      e.clientX - start.clientX,
      e.clientY - start.clientY,
    );
    if (moved > MOVE_LIMIT_PX) cancel();
  }

  function onClick() {
    cancel();
    if (!held) on.press();
    held = false;
  }

  if (getCurrentScope()) onScopeDispose(cancel);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: cancel,
    // A scroll takes the pointer away.
    onPointerCancel: cancel,
    onClick,
  };
}
