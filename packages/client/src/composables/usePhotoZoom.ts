import { computed, onScopeDispose, ref, watch } from "vue";

import { isMotionReduced } from "../motion";
import type { Sample } from "../swipeGesture";
import {
  boundsOf,
  type Bounds,
  doubleTapped,
  dragged,
  type Fingers,
  isDoubleTap,
  pinched,
  placed,
  type Point,
  swipedSlide,
  type Tap,
  WHOLE,
  type Zoom,
} from "../photoZoom";

// A finger that moved further, or stayed longer, didn't tap.
const TAP_SLOP_PX = 10;
const TAP_MS = 300;
const EASE_MS = 200;

// A finger that may yet swipe to another photo, in screen places.
type Lone = { from: Point; samples: Sample[] };

type Touching =
  // `from` and `zoom` are what a drag counts from.
  | {
      mode: "finger";
      finger: number;
      from: Point;
      zoom: Zoom;
      drags: boolean;
      lone: Lone | null;
    }
  | { mode: "pinch"; from: Fingers; zoom: Zoom };

// The frame's place and size on the screen, with the photo's in it.
const measure = (frame: HTMLElement) => {
  const image = frame.querySelector("img");
  if (!image || image.naturalWidth === 0) return null;

  const rect = frame.getBoundingClientRect();
  const natural = {
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
  // Its box as laid out: a transform leaves that alone.
  const room = { width: image.offsetWidth, height: image.offsetHeight };
  const bounds = boundsOf(rect, room, natural, window.devicePixelRatio);
  const middle = {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };

  return { rect, middle, bounds };
};

const pointOf = (touch: Touch, middle: Point): Point => {
  return { x: touch.clientX - middle.x, y: touch.clientY - middle.y };
};

// A finger alone on a zoomed photo, from where it landed.
const loneAt = (touch: Touch, time: number): Lone => {
  const from = { x: touch.clientX, y: touch.clientY };
  return { from, samples: [{ x: from.x, time }] };
};

const fingersOf = (a: Touch, b: Touch, middle: Point): Fingers => {
  const first = pointOf(a, middle);
  const second = pointOf(b, middle);
  const between = {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
  };
  const spread = Math.hypot(first.x - second.x, first.y - second.y);

  return { middle: between, spread: Math.max(1, spread) };
};

/**
 * The fingers on the open photo: pinch, drag, double tap, and a hard swipe to
 * the next. The frame around each photo takes the handlers. A photo that isn't
 * `shownId` is whole.
 */
export function usePhotoZoom(photos: {
  shownId: () => string;
  /** The sideways row the frames stand in. */
  row: () => HTMLElement | null | undefined;
  /** The shown one's place in the row. */
  place: () => { slide: number; total: number };
  /** Scrolls the row to another. */
  go: (slide: number, behavior: "instant" | "smooth") => void;
}) {
  const zoom = ref<Zoom>(WHOLE);
  const isZoomed = computed(() => zoom.value.scale > 1);
  // A double tap's way there.
  const isEased = ref(false);

  let touching: Touching | null = null;
  let frame: HTMLElement | null = null;
  let tap: Tap | null = null;
  let lastTap: Tap | null = null;

  // The phone turned: the same zoom, inside the new edges.
  let resizes: ResizeObserver | undefined;
  const watchFrame = (element: HTMLElement) => {
    if (element === frame) return;

    resizes?.disconnect();
    frame = element;
    resizes = new ResizeObserver(() => {
      const measured = measure(element);
      if (measured && isZoomed.value) {
        zoom.value = placed(zoom.value, measured.bounds);
      }
    });
    resizes.observe(element);
  };

  const reset = () => {
    zoom.value = WHOLE;
    isEased.value = false;
    touching = null;
    tap = null;
    lastTap = null;
  };
  watch(photos.shownId, reset);
  onScopeDispose(() => resizes?.disconnect());

  // Between two slides a zoom would stick there.
  const isSquare = (rect: DOMRect): boolean => {
    const row = photos.row();
    if (!row) return false;

    return Math.abs(rect.left - row.getBoundingClientRect().left) <= 1;
  };

  const fingerFrom = (
    touch: Touch,
    middle: Point,
    drags: boolean,
    lone: Lone | null = null,
  ): Touching => {
    const from = pointOf(touch, middle);
    const finger = touch.identifier;

    return { mode: "finger", finger, from, zoom: zoom.value, drags, lone };
  };

  const onTouchStart = (e: TouchEvent, id: string) => {
    const element = e.currentTarget as HTMLElement;
    const [first, second] = e.targetTouches;
    const measured = measure(element);
    tap = null;
    if (id !== photos.shownId() || !first || !measured) return;

    // Android already scrolls: nothing here can stop it.
    const isOurs = e.cancelable && isSquare(measured.rect);

    if (!second) {
      // A catch of a scroll is no tap.
      if (isOurs) {
        tap = { ...pointOf(first, measured.middle), time: e.timeStamp };
      }
      isEased.value = false;
      const isAlone = isOurs && isZoomed.value && e.touches.length === 1;
      const lone = isAlone ? loneAt(first, e.timeStamp) : null;
      touching = fingerFrom(first, measured.middle, isZoomed.value, lone);
      watchFrame(element);
      return;
    }

    lastTap = null;
    if (touching?.mode === "finger") touching.lone = null;
    if (!isOurs) return;

    e.preventDefault();
    isEased.value = false;
    const from = fingersOf(first, second, measured.middle);
    touching = { mode: "pinch", from, zoom: zoom.value };
    watchFrame(element);
  };

  const onTouchMove = (e: TouchEvent) => {
    const measured = measure(e.currentTarget as HTMLElement);
    if (touching === null || !measured) return;

    const { middle, bounds } = measured;
    const [first, second] = e.targetTouches;

    if (touching.mode === "pinch") {
      if (e.cancelable) e.preventDefault();
      if (first && second) {
        const to = fingersOf(first, second, middle);
        zoom.value = pinched(touching.zoom, touching.from, to, bounds);
      }
      return;
    }

    const id = touching.finger;
    const finger = [...e.targetTouches].find((t) => t.identifier === id);
    if (!finger) return;

    const to = pointOf(finger, middle);
    if (tap && Math.hypot(to.x - tap.x, to.y - tap.y) > TAP_SLOP_PX) {
      tap = null;
    }
    // A whole photo's one finger is the row's and the dialog's.
    if (!touching.drags) return;

    if (e.cancelable) e.preventDefault();
    zoom.value = dragged(touching.zoom, touching.from, to, bounds);

    // Another finger anywhere ends its chance.
    if (e.touches.length > 1) touching.lone = null;
    touching.lone?.samples.push({ x: finger.clientX, time: e.timeStamp });
  };

  // A hard swipe off the edge: the row goes on, still zoomed till it's there.
  const swipeOn = (e: TouchEvent, bounds: Bounds) => {
    if (touching?.mode !== "finger" || e.touches.length > 0) return;

    const { finger: id, lone, zoom: began } = touching;
    const lifted = [...e.changedTouches].find((t) => t.identifier === id);
    if (!lone || !lifted) return;

    const to = { x: lifted.clientX, y: lifted.clientY };
    const lift = { ...lone, zoom: began, to, time: e.timeStamp };
    const { slide, total } = photos.place();
    const next = swipedSlide(lift, bounds, slide, total);
    if (next !== null) {
      photos.go(next, isMotionReduced() ? "instant" : "smooth");
    }
  };

  const zoomByTap = (point: Tap, bounds: Bounds) => {
    isEased.value = !isMotionReduced();
    zoom.value = doubleTapped(zoom.value, point, bounds);
  };

  const onTouchEnd = (e: TouchEvent) => {
    const measured = measure(e.currentTarget as HTMLElement);
    const [first, second] = e.targetTouches;

    if (first) {
      if (touching?.mode !== "pinch" || !measured) return;

      // One lifted: the rest go on from where the photo is.
      const { middle } = measured;
      touching = second
        ? {
            mode: "pinch",
            from: fingersOf(first, second, middle),
            zoom: zoom.value,
          }
        : fingerFrom(first, middle, true);
      return;
    }

    if (measured) swipeOn(e, measured.bounds);
    touching = null;
    if (!tap || !measured || e.timeStamp - tap.time > TAP_MS) {
      lastTap = null;
      return;
    }
    if (lastTap && isDoubleTap(lastTap, tap)) {
      // Else its click lands on a bar that just came back.
      if (e.cancelable) e.preventDefault();
      zoomByTap(tap, measured.bounds);
      lastTap = null;
    } else {
      lastTap = tap;
    }
    tap = null;
  };

  const onTouchCancel = () => {
    touching = null;
    tap = null;
    lastTap = null;
  };

  /** The style of the photo `id`'s image. */
  const styleOf = (id: string) => {
    if (id !== photos.shownId()) return undefined;

    const { scale, x, y } = zoom.value;
    const transition = isEased.value
      ? `transform ${EASE_MS}ms ease-out`
      : undefined;
    // Never `will-change`: it would keep the small rendering.
    const transform = isZoomed.value
      ? `translate(${x}px, ${y}px) scale(${scale})`
      : undefined;

    return { transform, transition };
  };

  return {
    isZoomed,
    styleOf,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
  };
}
