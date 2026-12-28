<script setup lang="ts">
import { useTemplateRef } from "vue";

import { draggedDays } from "../draggedDays";

// Seven day buttons, Sunday first. The model holds ISO weekdays, sorted.
// A finger drawn across them sets those from the first to the one under it to
// what the first became. Come back from, a day is as it was.
const model = defineModel<number[]>({ required: true });

const dayName = (day: number, weekday: "long" | "narrow"): string => {
  const format = new Intl.DateTimeFormat(undefined, {
    weekday,
    timeZone: "UTC",
  });

  // June 2026 starts on a Monday, so the day of the month is the weekday.
  return format.format(Date.UTC(2026, 5, day));
};

const DAYS = [7, 1, 2, 3, 4, 5, 6].map((day) => ({
  day,
  letter: dayName(day, "narrow"),
  name: dayName(day, "long"),
}));

// ============= Picking =============

// A drag's click isn't a pick. A keyboard's has no `detail`.
function onClick(e: MouseEvent, day: number) {
  if (dragged && e.detail !== 0) return;

  model.value = model.value.includes(day)
    ? model.value.filter((d) => d !== day)
    : [...model.value, day].sort((a, b) => a - b);
}

// ============= Dragging =============

const root = useTemplateRef("root");
const ROW = DAYS.map(({ day }) => day);
// The finger down: the days as it landed, and the places it landed and is at.
let press: { before: number[]; first: number; over: number } | null = null;
let dragged = false;

// The button's place in the row under `x`, whatever the height.
const placeAt = (x: number): number => {
  const { left, width } = root.value!.getBoundingClientRect();
  const place = Math.floor(((x - left) / width) * DAYS.length);

  return Math.min(DAYS.length - 1, Math.max(0, place));
};

function onPointerDown(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return;

  const first = placeAt(e.clientX);
  dragged = false;
  press = { before: model.value, first, over: first };
}

function onPointerMove(e: PointerEvent) {
  if (press === null || !e.isPrimary) return;
  // Let go outside the row, before it became a drag.
  if (e.buttons === 0) {
    press = null;
    return;
  }

  const over = placeAt(e.clientX);
  if (over === press.over) return;

  press.over = over;
  dragged = true;
  root.value!.setPointerCapture(e.pointerId);
  model.value = draggedDays(press.before, ROW, press.first, over);
  // A form around it takes this for a change.
  root.value!.dispatchEvent(new Event("input", { bubbles: true }));
}

// Also when the browser takes the finger to scroll.
function onPointerEnd() {
  press = null;
}
</script>

<template>
  <div
    ref="root"
    class="weekday-picker"
    role="group"
    data-own-swipe
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerEnd"
    @pointercancel="onPointerEnd"
  >
    <button
      v-for="{ day, letter, name } in DAYS"
      :key="day"
      type="button"
      class="day"
      :aria-label="name"
      :aria-pressed="model.includes(day)"
      @click="onClick($event, day)"
    >
      <span class="circle">{{ letter }}</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.weekday-picker {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  // Up and down still scrolls, sideways is the drag.
  touch-action: pan-y;
  user-select: none;
}
// The whole column is tapped, the circle only drawn in it.
.day {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: r.$touch-target;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 0.875rem;
  cursor: pointer;

  &[aria-pressed="true"] .circle {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;
  }
}
.circle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: calc(100% - 0.25rem);
  max-width: r.$touch-target;
  aspect-ratio: 1;
  border: 1px solid var(--color-border-soft);
  border-radius: 50%;
  color: var(--color-text-muted);
}
</style>
