import { hasOverlay, usePersistedRef } from "@journal/ui-common";
import { computed, onBeforeUnmount, onMounted, type Ref } from "vue";

import {
  clampColumn,
  DEFAULT_HOUR,
  directionOf,
  hoursAt,
  type Pull,
  pullTo,
  runLeft,
  scrollTopFor,
  startPull,
  zoomedHour,
} from "../calendarGesture";

// A tap this soon after a scroll caught the grid moving.
const STILL_MS = 100;

type Touching =
  | { mode: "undecided" | "vertical"; finger: number; x: number; y: number }
  | { mode: "sideways"; finger: number; pull: Pull }
  | {
      mode: "pinch";
      spread: number;
      hour: number;
      /** Hours into the day between the fingers. */
      hours: number;
      /** Where that is, under the columns' heads. */
      below: number;
    };

const isHour = (value: string): value is string => Number(value) > 0;

const isMotionReduced = (): boolean => {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

const spreadOf = (a: Touch, b: Touch): number => {
  return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
};

/**
 * The calendar grid's sideways place, its swipe, pinch and arrow keys. Up and
 * down stays the scroller's own. The grid takes the handlers returned.
 */
export function useCalendarGesture(grid: {
  scroller: () => HTMLElement | null | undefined;
  left: Ref<number>;
  shown: Ref<number>;
  count: () => number;
  columnWidth: () => number;
  /** The left column is to stay: a swipe let go, or a key moved it. */
  settled: () => void;
}) {
  // Kept on the device.
  const stored = usePersistedRef(
    "journal-calendar-hour",
    String(DEFAULT_HOUR),
    isHour,
  );
  const hourHeight = computed(() => Number(stored.value));

  let touch: Touching | null = null;
  let scrolledAt = 0;
  // Whether this touch's click is to be dropped.
  let eatsTap = false;

  // ============= Sideways place =============

  // In columns. What shows trails `aim` by what's left of `lag`.
  let aim = 0;
  let lag = 0;
  let ranAt = 0;
  let frame = 0;

  const draw = () => {
    const scroller = grid.scroller();
    if (!scroller) return;

    const behind = lag * runLeft(performance.now() - ranAt);
    scroller.scrollLeft = (aim + behind) * grid.columnWidth();
    frame = behind === 0 ? 0 : requestAnimationFrame(draw);
  };

  // With `runs`, from where they show now. Else any run on goes on toward it.
  const showAt = (columns: number, runs: boolean) => {
    const scroller = grid.scroller();
    const width = grid.columnWidth();
    if (runs && scroller && width > 0) {
      lag = isMotionReduced() ? 0 : scroller.scrollLeft / width - columns;
      ranAt = performance.now();
    }
    aim = columns;
    cancelAnimationFrame(frame);
    draw();
  };

  /** Puts `index` on the left, running there or at once. */
  const moveTo = (index: number, runs = false) => {
    grid.left.value = index;
    if (!runs) lag = 0;
    showAt(index, runs);
  };

  const step = (columns: number) => {
    const next = grid.left.value + columns;
    moveTo(clampColumn(next, grid.shown.value, grid.count()), true);
    grid.settled();
  };

  // Lets go of a swipe: back to the day held.
  const release = (day: number) => {
    moveTo(day, true);
    grid.settled();
  };

  // ============= Pinch =============

  const headHeight = (): number | undefined => {
    const corner = grid.scroller()?.querySelector<HTMLElement>(".corner");
    return corner?.offsetHeight;
  };

  const startPinch = (a: Touch, b: Touch) => {
    const scroller = grid.scroller();
    const head = headHeight();
    if (!scroller || head === undefined) return;

    const top = scroller.getBoundingClientRect().top + head;
    const below = (a.clientY + b.clientY) / 2 - top;
    const hour = hourHeight.value;
    const hours = hoursAt(scroller.scrollTop, below, hour);

    eatsTap = true;
    touch = { mode: "pinch", spread: spreadOf(a, b), hour, hours, below };
  };

  const pinch = (start: Touching & { mode: "pinch" }, a: Touch, b: Touch) => {
    const scroller = grid.scroller();
    const head = headHeight();
    if (!scroller || head === undefined) return;

    const fit = (scroller.clientHeight - head) / 24;
    const hour = zoomedHour(start.hour, start.spread, spreadOf(a, b), fit);
    stored.value = String(hour);
    // The hours are redrawn before the scroll can reach its place.
    requestAnimationFrame(() => {
      scroller.scrollTop = scrollTopFor(start.hours, start.below, hour);
    });
  };

  // ============= Touches =============

  const onTouchStart = (e: TouchEvent) => {
    const [first, second] = e.touches;
    if (first !== undefined && second === undefined) {
      const { identifier: finger, clientX: x, clientY: y } = first;
      touch = { mode: "undecided", finger, x, y };
      return;
    }

    // Once Android scrolls, a second finger can't stop it: no pinch then.
    if (touch?.mode === "sideways" || !e.cancelable) return;
    if (first !== undefined && second !== undefined) startPinch(first, second);
  };

  const onTouchMove = (e: TouchEvent) => {
    if (touch === null || touch.mode === "vertical") return;

    if (touch.mode === "pinch") {
      if (e.cancelable) e.preventDefault();
      const [first, second] = e.touches;
      if (first !== undefined && second !== undefined) {
        pinch(touch, first, second);
      }
      return;
    }

    const id = touch.finger;
    const finger = [...e.touches].find((t) => t.identifier === id);
    const scroller = grid.scroller();
    if (finger === undefined || !scroller) return;

    if (touch.mode === "undecided") {
      const { x, y } = touch;
      const direction = directionOf(finger.clientX - x, finger.clientY - y);
      if (direction === null) return;

      if (direction === "vertical" || !e.cancelable) {
        touch = { mode: "vertical", finger: id, x, y };
        return;
      }
      eatsTap = true;
      const left = grid.left.value;
      const pull = startPull(left, x, grid.shown.value, grid.count());
      touch = { mode: "sideways", finger: id, pull };
    }

    if (touch.mode !== "sideways") return;

    // Keeps Android from scrolling under it.
    if (e.cancelable) e.preventDefault();
    const held = touch.pull.day;
    const next = pullTo(touch.pull, finger.clientX, scroller.clientWidth);
    touch.pull = next.pull;
    const { day } = next.pull;
    grid.left.value = day;
    showAt(day + next.offset, day !== held);
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (touch?.mode === "sideways") {
      const { finger: id, pull } = touch;
      const lifted = [...e.changedTouches].some((t) => t.identifier === id);
      if (!lifted) return;

      touch = null;
      release(pull.day);
      return;
    }

    if (e.touches.length === 0) touch = null;
  };

  const onTouchCancel = () => {
    if (touch?.mode === "sideways") release(touch.pull.day);
    touch = null;
  };

  // ============= Taps =============

  const onPointerDown = (e: PointerEvent) => {
    if (!e.isPrimary) return;

    eatsTap = performance.now() - scrolledAt < STILL_MS;
    // A run still going lands at once.
    if (frame !== 0) moveTo(grid.left.value);
  };

  const onScroll = () => {
    scrolledAt = performance.now();
  };

  const onClick = (e: MouseEvent) => {
    // A keyboard's or screen reader's click has no point.
    if (e.detail === 0 || !eatsTap) return;

    e.preventDefault();
    e.stopPropagation();
  };

  // ============= Keyboard =============

  // Tabbing onto a day off the screen brings it in.
  const onFocusIn = (e: FocusEvent) => {
    const column = (e.target as Element).closest(".calendar-column");
    const columns = column?.parentElement?.querySelectorAll(
      ":scope > .calendar-column",
    );
    if (!column || !columns) return;

    const index = [...columns].indexOf(column);
    const left = grid.left.value;
    if (index < left) step(index - left);
    const past = index - (left + grid.shown.value - 1);
    if (past > 0) step(past);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // Arrows in a box or a choice are its own.
    if (e.target instanceof HTMLInputElement || hasOverlay()) return;

    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  };

  // A grid of another width keeps its left column.
  let resizes: ResizeObserver | undefined;
  onMounted(() => {
    window.addEventListener("keydown", onKeyDown);

    const scroller = grid.scroller();
    if (!scroller) return;

    resizes = new ResizeObserver(() => moveTo(grid.left.value));
    resizes.observe(scroller);
  });
  onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKeyDown);
    cancelAnimationFrame(frame);
    resizes?.disconnect();
  });

  return {
    hourHeight,
    moveTo,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    onPointerDown,
    onScroll,
    onClick,
    onFocusIn,
  };
}
