import { hasOverlay, usePersistedRef } from "@journal/ui-common";
import { computed, onBeforeUnmount, onMounted, ref, type Ref } from "vue";

import {
  clampColumn,
  DEFAULT_HOUR,
  type Drag,
  dragTo,
  hoursAt,
  releaseColumn,
  scrollTopFor,
  slideLeft,
  startDrag,
  zoomedHour,
} from "../calendarGesture";
import { isMotionReduced } from "../motion";
import { type Sample, speedAt } from "../swipeGesture";

// A tap this soon after a scroll caught the grid moving.
const STILL_MS = 100;

type Touching =
  | {
      mode: "drag";
      finger: number;
      drag: Drag;
      /** The whole column a flick counts from. */
      began: number;
      /** Where the columns showed as the finger landed, and show now. */
      landed: number;
      at: number;
      samples: Sample[];
    }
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

// A finger that landed on the box for a new thing: the box's alone.
const isOnBox = (touch: Touch): boolean => {
  return (touch.target as Element).closest(".calendar-time-box") !== null;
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
  // Whether this touch stopped the columns mid-slide.
  let caught = false;

  // ============= Sideways place =============

  // In columns. What shows trails `aim` by what's left of `lag`.
  let aim = 0;
  let lag = 0;
  let slidAt = 0;
  let frame = 0;
  // Whole, so a drag redraws only on reaching another column.
  // Where the slide going set out from, else where the columns are.
  const slidFrom = ref(grid.left.value);

  const draw = () => {
    const scroller = grid.scroller();
    if (!scroller) return;

    const behind = lag * slideLeft(performance.now() - slidAt);
    scroller.scrollLeft = (aim + behind) * grid.columnWidth();
    if (behind === 0) slidFrom.value = Math.round(aim);
    frame = behind === 0 ? 0 : requestAnimationFrame(draw);
  };

  // The column at the left edge, between two while they move.
  const columnShown = (): number => {
    const scroller = grid.scroller();
    const width = grid.columnWidth();

    return scroller && width > 0
      ? scroller.scrollLeft / width
      : grid.left.value;
  };

  // With `slides`, from where they show now. Else at once.
  const showAt = (columns: number, slides: boolean) => {
    lag = slides && !isMotionReduced() ? columnShown() - columns : 0;
    slidAt = performance.now();
    aim = columns;
    slidFrom.value = Math.round(columns + lag);
    cancelAnimationFrame(frame);
    draw();
  };

  /** Puts `index` on the left, sliding there or at once. */
  const moveTo = (index: number, slides = false) => {
    grid.left.value = index;
    showAt(index, slides);
  };

  const step = (columns: number) => {
    const next = grid.left.value + columns;
    moveTo(clampColumn(next, grid.shown.value, grid.count()), true);
    grid.settled();
  };

  // Lets a swipe's columns go, to the day its finger says.
  const release = (
    swipe: { began: number; landed: number; at: number },
    speed: number,
  ) => {
    caught = false;
    const { at, began, landed } = swipe;
    const shown = grid.shown.value;
    const target = releaseColumn({
      at,
      began,
      landed,
      speed,
      shown,
      last: grid.count() - shown,
    });
    moveTo(target, true);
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

  // A slide still going stops where it is.
  const catchSlide = () => {
    if (frame === 0) return;

    cancelAnimationFrame(frame);
    frame = 0;
    caught = true;
    eatsTap = true;
  };

  const onTouchStart = (e: TouchEvent) => {
    if ([...e.touches].some(isOnBox)) {
      // Nothing moves under it. The slide goes on once it lifts.
      if (e.touches.length === 1) catchSlide();
      return;
    }

    const [first, second] = e.touches;
    if (first !== undefined && second === undefined) {
      const { identifier: finger, clientX: x, clientY: y } = first;
      catchSlide();
      const landed = columnShown();
      touch = {
        mode: "drag",
        finger,
        drag: startDrag(x, y, landed),
        // A slide going, or just caught, counts from its end.
        began: grid.left.value,
        landed,
        at: landed,
        samples: [{ x, time: e.timeStamp }],
      };
      return;
    }

    // Once Android scrolls, a second finger can't stop it: no pinch then.
    const isSwiping = touch?.mode === "drag" && touch.drag.way === "sideways";
    if (isSwiping || !e.cancelable) return;
    if (first !== undefined && second !== undefined) startPinch(first, second);
  };

  const onTouchMove = (e: TouchEvent) => {
    if (touch === null) return;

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
    const width = grid.columnWidth();
    if (finger === undefined || width === 0) return;

    const { clientX: x, clientY: y } = finger;
    const last = grid.count() - grid.shown.value;
    const { drag, column } = dragTo(touch.drag, x, y, width, last);
    // Android already scrolls: too late to take it sideways.
    const isTooLate = touch.drag.way === null && !e.cancelable;
    if (column !== null && isTooLate) {
      touch.drag = { ...drag, way: "vertical" };
      return;
    }
    touch.drag = drag;
    touch.samples.push({ x, time: e.timeStamp });
    if (column === null) return;
    touch.at = column;

    eatsTap = true;
    // Keeps Android from scrolling under it.
    if (e.cancelable) e.preventDefault();
    grid.left.value = Math.round(column);
    showAt(column, false);
  };

  // The end of a touch: a swipe's, or one that caught a slide.
  const endTouch = (speed = 0) => {
    const ended = touch;
    touch = null;
    if (ended?.mode === "drag" && ended.drag.way === "sideways") {
      release(ended, speed);
    } else if (caught) {
      // `left` still holds the caught slide's end.
      caught = false;
      moveTo(grid.left.value, true);
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (touch?.mode === "drag" && touch.drag.way === "sideways") {
      const { finger: id, samples } = touch;
      const lifted = [...e.changedTouches].find((t) => t.identifier === id);
      if (lifted) endTouch(speedAt(samples, lifted.clientX, e.timeStamp));
      return;
    }

    if (e.touches.length === 0) endTouch();
  };

  const onTouchCancel = () => {
    endTouch();
  };

  // ============= Taps =============

  const onPointerDown = (e: PointerEvent) => {
    if (!e.isPrimary) return;

    eatsTap = performance.now() - scrolledAt < STILL_MS;
    // A mouse's click lands a slide still going. A finger catches it.
    if (e.pointerType !== "touch" && frame !== 0) moveTo(grid.left.value);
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
    const target = e.target as Element;
    // Not a tapped button's: that would pull back a slide going.
    if (!target.matches(":focus-visible")) return;

    const column = target.closest(".calendar-column");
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
    slidFrom,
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
