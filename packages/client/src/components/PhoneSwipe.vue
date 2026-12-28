<script setup lang="ts">
import { hasOverlay, LONG_PRESS_MS } from "@journal/ui-common";
import { computed, nextTick, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { isMotionReduced } from "../motion";
import { shownOffset, type Sides, swipeStep } from "../screenSwipe";
import { directionOf, type Sample, SLIDE_MS, speedAt } from "../swipeGesture";

// The screen in its slot follows a finger sideways to the one beside it. Only
// that one's name shows until the finger lets go.
const props = defineProps<{ sides: Sides | null }>();

// A focused one selects and scrolls under the finger.
const TEXT_BOXES = "textarea, input:not([type=checkbox], [type=radio])";

const route = useRoute();
const router = useRouter();

// How far the screen shows moved, in px.
const offset = ref(0);
const isSliding = ref(false);

const coming = computed(() => {
  if (offset.value === 0) return null;

  return offset.value < 0 ? props.sides?.next : props.sides?.previous;
});
const slideStyle = computed(() =>
  isSliding.value ? { transitionDuration: `${SLIDE_MS}ms` } : {},
);

// ============= The finger =============

type Touching = {
  finger: number;
  x: number;
  y: number;
  way: "sideways" | "vertical" | null;
  samples: Sample[];
};

let touch: Touching | null = null;
// Let go and on its way: one screen at a time.
let isLeaving = false;

// What keeps its finger says so with `data-own-swipe`.
const isTaken = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return true;
  if (target.closest("[data-own-swipe]") !== null) return true;

  const box = target.closest(TEXT_BOXES);
  return box !== null && box === document.activeElement;
};

// Leaving would stop what says so with `data-busy`, like a recording.
const isHeld = (): boolean => {
  return hasOverlay() || document.querySelector("[data-busy]") !== null;
};

const slideTo = (px: number) => {
  isSliding.value = !isMotionReduced();
  offset.value = px;
};

const drop = () => {
  if (touch?.way === "sideways") slideTo(0);
  touch = null;
};

function onTouchStart(e: TouchEvent) {
  if (isLeaving) return;
  // A second finger ends it.
  if (e.touches.length > 1) return drop();

  isSliding.value = false;
  offset.value = 0;
  touch = null;
  const [first] = e.touches;
  if (first === undefined || props.sides === null) return;
  if (isHeld() || isTaken(e.target)) return;

  const { identifier: finger, clientX: x, clientY: y } = first;
  const samples = [{ x, time: e.timeStamp }];
  touch = { finger, x, y, way: null, samples };
}

function onTouchMove(e: TouchEvent) {
  if (touch === null || props.sides === null) return;

  const id = touch.finger;
  const finger = [...e.touches].find((t) => t.identifier === id);
  if (finger === undefined) return;

  const { clientX: x, clientY: y } = finger;
  const dx = x - touch.x;
  if (touch.way === null) {
    touch.way = directionOf(dx, y - touch.y);
    // Scrolling already, or rested: it holds or selects.
    const isTooLate =
      !e.cancelable || e.timeStamp - touch.samples[0]!.time >= LONG_PRESS_MS;
    const isRefused = isTooLate || isHeld() || isTaken(e.target);
    if (touch.way === "sideways" && isRefused) touch.way = "vertical";
  }
  if (touch.way !== "sideways") return;

  // Keeps Android from scrolling under it.
  if (e.cancelable) e.preventDefault();
  touch.samples.push({ x, time: e.timeStamp });
  offset.value = shownOffset(dx, props.sides);
}

async function onTouchEnd(e: TouchEvent) {
  const ended = touch;
  if (ended === null) return;

  const lifted = [...e.changedTouches].find(
    (t) => t.identifier === ended.finger,
  );
  if (lifted === undefined) return;
  touch = null;
  if (ended.way !== "sideways") return;

  const width = (e.currentTarget as HTMLElement).clientWidth;
  const speed = speedAt(ended.samples, lifted.clientX, e.timeStamp);
  const step = swipeStep(lifted.clientX - ended.x, speed, width);
  const side = step === 1 ? props.sides?.next : props.sides?.previous;
  if (step === 0 || !side) return slideTo(0);

  await leave(side.to, -step * width);
}

// ============= Leaving =============

async function leave(to: NonNullable<Sides["next"]>["to"], end: number) {
  isLeaving = true;
  // Saves what's typed and closes the keyboard, as an arrow's tap does.
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  const from = route.fullPath;
  slideTo(end);
  const wait = isMotionReduced() ? 0 : SLIDE_MS;
  await new Promise((resolve) => setTimeout(resolve, wait));

  // Gone elsewhere meanwhile: that stands.
  if (route.fullPath === from && !hasOverlay()) await router.replace(to);
  await nextTick();
  isSliding.value = false;
  offset.value = 0;
  isLeaving = false;
}

// The screen touched may be gone, its touches with it.
watch(
  () => route.fullPath,
  () => {
    if (isLeaving) return;

    touch = null;
    isSliding.value = false;
    offset.value = 0;
  },
);
</script>

<template>
  <div
    class="phone-swipe"
    @touchstart.passive="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="drop"
  >
    <div
      class="moving"
      :class="{ sliding: isSliding, inert: isSliding && offset !== 0 }"
      :style="[
        slideStyle,
        offset === 0 ? {} : { transform: `translateX(${offset}px)` },
      ]"
    >
      <slot />
    </div>
    <div
      v-if="sides !== null"
      class="coming"
      :class="{ sliding: isSliding, right: offset < 0 }"
      :style="[slideStyle, { width: `${Math.abs(offset)}px` }]"
      aria-hidden="true"
    >
      <span v-if="coming" class="words">{{ coming.label }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-swipe {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.moving {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.moving.sliding {
  transition-property: transform;
  transition-timing-function: ease-out;
}
// No tap lands on a screen on its way out.
.inert {
  pointer-events: none;
}
// The strip the screen has left.
.coming {
  @include p.note;
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  white-space: nowrap;
  pointer-events: none;

  &.right {
    right: 0;
    left: auto;
  }

  &.sliding {
    transition-property: width;
    transition-timing-function: ease-out;
  }
}
</style>
