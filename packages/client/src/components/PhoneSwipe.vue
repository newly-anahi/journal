<script setup lang="ts">
import { hasOverlay, LONG_PRESS_MS } from "@journal/ui-common";
import { DateTime } from "luxon";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import {
  useRoute,
  useRouter,
  type RouteLocationNormalizedLoaded,
} from "vue-router";

import { useToday } from "../composables/useToday";
import { isMotionReduced } from "../motion";
import {
  pageKeyOf,
  shownOffset,
  sidesAt,
  swipeStep,
  type Beside as SideOf,
} from "../screenSwipe";
import {
  directionOf,
  type Sample,
  SLIDE_MS,
  speedAt,
  STILL_MS,
} from "../swipeGesture";
import {
  alone,
  emptyStrip,
  hasBeside,
  settle,
  shownPage,
  standBy,
  turnTo,
  type Beside,
  type Page,
  type Side,
  type Standing,
  type Strip,
} from "../swipePages";
import PhonePage from "./PhonePage.vue";

// The app's screens. A day, a week or a list follows a finger sideways, the one
// beside it coming in whole.

type Address = RouteLocationNormalizedLoaded;

// A focused one selects and scrolls under the finger.
const TEXT_BOXES = "textarea, input:not([type=checkbox], [type=radio])";
const SIDES: Side[] = ["previous", "next"];

const route = useRoute();
const router = useRouter();
const today = useToday();

const root = useTemplateRef("root");
const moving = useTemplateRef("moving");

const sides = computed(() => sidesAt(route, today.value));

// ============= The pages =============

// Read now: at midnight `today` may not have turned yet.
const dateNow = () => DateTime.now().toISODate();

const standingAt = (address: Address, name: string | null) => {
  return { key: pageKeyOf(address, today.value), address, name };
};

const standingSide = (side: SideOf | null): Standing<Address> | null => {
  if (side === null) return null;

  const address = router.resolve(side.to) as Address;
  return standingAt(address, side.label);
};

const besideNow = (): Beside<Address> => {
  const found = sidesAt(router.currentRoute.value, today.value);

  return {
    previous: standingSide(found?.previous ?? null),
    next: standingSide(found?.next ?? null),
  };
};

const strip = shallowRef<Strip<Address>>(
  turnTo(
    emptyStrip(),
    standingAt(router.currentRoute.value, null),
    0,
    dateNow(),
  ),
);

const pageStyle = (page: Page<Address>) => {
  const far = page.at - strip.value.at;

  return far === 0 ? {} : { transform: `translateX(${far * 100}%)` };
};

// For one a finger reaches before it was made.
const makeBeside = (side: Side) => {
  if (hasBeside(strip.value, side)) return;

  const standing = besideNow()[side];
  if (standing === null) return;

  strip.value = standBy(strip.value, side, standing, dateNow());
};

// ============= The slide =============

// How far the pages show moved, in px.
const offset = ref(0);
const isSliding = ref(false);
// Counts the slides stopped, so one not started yet never does.
let slides = 0;
let slideEnd: number | undefined;

const movingStyle = computed(() => ({
  ...(isSliding.value ? { transitionDuration: `${SLIDE_MS}ms` } : {}),
  ...(offset.value === 0 ? {} : { transform: `translateX(${offset.value}px)` }),
}));

const stopSlide = () => {
  slides += 1;
  clearTimeout(slideEnd);
  isSliding.value = false;
};

/** From where the pages show, to the page shown. */
async function slideHome() {
  // Already on its way there, or there.
  if (offset.value === 0) return planStandby();

  stopSlide();
  if (isMotionReduced()) {
    offset.value = 0;
    return planStandby();
  }

  const mine = slides;
  // Drawn where it is first, or nothing is left to slide.
  await nextTick();
  if (mine !== slides) return;

  void moving.value?.offsetWidth;
  isSliding.value = true;
  offset.value = 0;
  slideEnd = window.setTimeout(() => {
    isSliding.value = false;
    planStandby();
  }, SLIDE_MS);
}

/** Stops a slide where it is, and says where that is. */
const catchSlide = (): number => {
  const pages = moving.value;
  const at =
    isSliding.value && pages !== null
      ? new DOMMatrixReadOnly(getComputedStyle(pages).transform).m41
      : offset.value;

  stopSlide();
  offset.value = at;
  return at;
};

// ============= The finger =============

type Touching = {
  finger: number;
  x: number;
  y: number;
  /** Where the pages showed as it landed. */
  from: number;
  way: "sideways" | "vertical" | null;
  samples: Sample[];
};

let touch: Touching | null = null;
// Any finger on the screens, swiping or not.
let isDown = false;

// What keeps its finger says so with `data-own-swipe`.
const isTaken = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return true;
  if (target.closest("[data-own-swipe]") !== null) return true;

  const box = target.closest(TEXT_BOXES);
  return box !== null && box === document.activeElement;
};

// Leaving would stop what says so with `data-busy`, like a recording.
const isHeld = (): boolean => {
  const busy = moving.value?.querySelector(
    ".phone-page:not([inert]) [data-busy]",
  );

  return hasOverlay() || (busy !== null && busy !== undefined);
};

// A finger that rested holds a row, or drags a selection.
const isHolding = (target: EventTarget | null, rested: number): boolean => {
  if (rested < LONG_PRESS_MS || !(target instanceof Element)) return false;
  if (target.closest("[data-holdable]") !== null) return true;

  return window.getSelection()?.isCollapsed === false;
};

const drop = () => {
  touch = null;
  slideHome();
};

function onTouchStart(e: TouchEvent) {
  isDown = true;
  stopStandby();
  // A second finger ends it.
  if (e.touches.length > 1) {
    if (touch !== null) drop();
    return;
  }

  touch = null;
  const [first] = e.touches;
  if (first === undefined || sides.value === null) return;
  if (isHeld() || isTaken(e.target)) return;

  const { identifier: finger, clientX: x, clientY: y } = first;
  const samples = [{ x, time: e.timeStamp }];
  // A finger on a slide takes hold of it.
  const from = catchSlide();
  touch = { finger, x, y, from, way: null, samples };
}

function onTouchMove(e: TouchEvent) {
  const found = sides.value;
  if (touch === null || found === null) return;

  const id = touch.finger;
  const finger = [...e.touches].find((t) => t.identifier === id);
  if (finger === undefined) return;

  const { clientX: x, clientY: y } = finger;
  const dx = x - touch.x;
  if (touch.way === null) {
    touch.way = directionOf(dx, y - touch.y);
    const rested = e.timeStamp - touch.samples[0]!.time;
    const isRefused =
      isHeld() || isTaken(e.target) || isHolding(e.target, rested);
    if (touch.way === "sideways" && isRefused) touch.way = "vertical";
    if (touch.way === "vertical") slideHome();
  }
  if (touch.way !== "sideways") return;

  // Keeps Android from scrolling under it.
  if (e.cancelable) e.preventDefault();
  touch.samples.push({ x, time: e.timeStamp });

  const width = moving.value?.clientWidth ?? 0;
  // Never past the pages beside, nor short of where it was caught.
  const lowest = Math.min(-width, touch.from);
  const highest = Math.max(width, touch.from);
  const moved = Math.min(highest, Math.max(lowest, touch.from + dx));
  offset.value = shownOffset(moved, found);
  if (offset.value !== 0) makeBeside(offset.value < 0 ? "next" : "previous");
}

function onTouchEnd(e: TouchEvent) {
  isDown = e.touches.length > 0;
  const ended = touch;
  if (ended === null) return planStandby();

  const lifted = [...e.changedTouches].find(
    (t) => t.identifier === ended.finger,
  );
  if (lifted === undefined) return;
  touch = null;
  if (ended.way !== "sideways") return slideHome();

  const width = moving.value?.clientWidth ?? 0;
  const speed = speedAt(ended.samples, lifted.clientX, e.timeStamp);
  const dx = lifted.clientX - ended.x;
  const step = swipeStep(dx, speed, width, ended.from);
  if (step === 0) return slideHome();

  const side: Side = step === 1 ? "next" : "previous";
  if (!sides.value?.[side] || hasOverlay()) return slideHome();

  turnPage(side, step);
}

function onTouchCancel(e: TouchEvent) {
  isDown = e.touches.length > 0;
  drop();
}

// ============= Turning =============

// The swipe whose address is being set.
let swiped: { key: string; step: -1 | 1 } | null = null;

// Saves what's typed and closes the keyboard.
const blurOwn = () => {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement)) return;

  if (root.value?.contains(focused)) focused.blur();
};

// The address changes at once: the pages slide into place after it.
async function turnPage(side: Side, step: -1 | 1) {
  makeBeside(side);
  const to = sides.value?.[side]?.to;
  if (to === undefined) return;

  const address = router.resolve(to) as Address;
  swiped = { key: pageKeyOf(address, today.value), step };
  blurOwn();
  if (await router.replace(to)) slideHome();
}

watch(router.currentRoute, (address) => {
  const to = standingAt(address, null);
  const from = shownPage(strip.value);
  const step = swiped?.key === to.key ? swiped.step : 0;
  swiped = null;

  const isSamePage = from?.key === to.key;
  if (!isSamePage) blurOwn();
  let next = turnTo(strip.value, to, step, dateNow());
  if (isSamePage) {
    strip.value = next;
    return planStandby();
  }

  if (step === 0) next = settle(next, besideNow(), dateNow());
  // A dialog left open goes with its page.
  strip.value = hasOverlay() ? alone(next) : next;

  // The screen under the finger is another.
  touch = null;
  stopSlide();
  if (step === 0) {
    offset.value = 0;
    return planStandby();
  }
  // The pages changed places: they show where they did.
  offset.value += step * (moving.value?.clientWidth ?? 0);
  slideHome();
});

// ============= Standing by =============

// The pages whose content shows.
const inPages = new Set<number>();
let stillTimer: number | undefined;
let idleTask: number | undefined;

// iOS has no idle callback.
const hasIdle = "requestIdleCallback" in globalThis;

function stopStandby() {
  clearTimeout(stillTimer);
  if (idleTask !== undefined && hasIdle) cancelIdleCallback(idleTask);
  idleTask = undefined;
}

/** Makes the pages beside once nothing else has happened for a while. */
function planStandby() {
  stopStandby();
  stillTimer = window.setTimeout(() => {
    if (!hasIdle) return keepStandby();

    idleTask = requestIdleCallback(keepStandby);
  }, STILL_MS);
}

const isTyping = (): boolean => {
  return document.activeElement?.matches(TEXT_BOXES) === true;
};

// One page a turn, so each is its own short task.
function keepStandby() {
  // Each of these plans again as it ends.
  if (isDown || isSliding.value || offset.value !== 0) return;
  const shown = shownPage(strip.value);
  if (shown === undefined || !inPages.has(shown.id)) return;
  if (hasOverlay() || isTyping()) return planStandby();

  const beside = besideNow();
  let next = settle(strip.value, beside, dateNow());
  const missing = SIDES.find(
    (side) => beside[side] !== null && !hasBeside(next, side),
  );
  if (missing !== undefined) {
    next = standBy(next, missing, beside[missing]!, dateNow());
    planStandby();
  }
  strip.value = next;
}

function onPageIn(id: number) {
  inPages.add(id);
  planStandby();
}

watch(today, planStandby);
onBeforeUnmount(() => {
  stopStandby();
  stopSlide();
});
</script>

<template>
  <div
    ref="root"
    class="phone-swipe"
    :class="{ swipes: sides !== null }"
    @touchstart.passive="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchCancel"
    @scroll.capture.passive="planStandby"
  >
    <main
      ref="moving"
      class="moving"
      :class="{ sliding: isSliding }"
      :style="movingStyle"
    >
      <PhonePage
        v-for="page in strip.pages"
        :key="page.id"
        :style="pageStyle(page)"
        :address="page.address"
        :arrived="page.at === strip.at"
        :name="page.name"
        @in="onPageIn(page.id)"
      />
    </main>
  </div>
</template>

<style scoped lang="scss">
.phone-swipe {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  // Not `hidden`: a `scrollIntoView` could move that sideways.
  overflow: clip;
}
// A sideways finger is never the browser's, even while a screen glides.
.swipes,
.swipes :deep(.phone-screen) {
  touch-action: pan-y pinch-zoom;
}
.moving {
  position: relative;
  flex: 1;
  min-height: 0;
}
.moving.sliding {
  transition-property: transform;
  transition-timing-function: ease-out;
}
</style>
