<script setup lang="ts">
import { computed } from "vue";

import { boxText } from "../calendarGesture";
import { clockTimeAt, formatTimeRange } from "../dates";
import { type BoxPart, draggedBox, type TimeBox } from "../timeBox";
import CalendarBoxText from "./CalendarBoxText.vue";

// A new thing's time on the columns, dragged to move it, its handles to size
// it. For a finger or a mouse: a screen reader has the form's time rows.
const props = defineProps<{
  box: TimeBox;
  /** Its day's place among the columns. */
  column: number;
  hourHeight: number;
}>();

const emit = defineEmits<{
  /** `x` is the finger's, to take the day from: null from a handle. */
  change: [box: TimeBox, x: number | null];
}>();

const place = computed(() => ({
  "--column": props.column,
  "--from": props.box.start / 60,
  "--length": (props.box.end - props.box.start) / 60,
}));

const text = computed(() => {
  const height = ((props.box.end - props.box.start) / 60) * props.hourHeight;
  return boxText(height);
});
const times = computed(() =>
  formatTimeRange(clockTimeAt(props.box.start), clockTimeAt(props.box.end)),
);

// The one finger on it, what it landed on, and the box as it did.
let held: { id: number; part: BoxPart; y: number; box: TimeBox } | null = null;

function grab(part: BoxPart, e: PointerEvent) {
  // A second finger is ignored.
  if (held !== null || !e.isPrimary || e.button !== 0) return;

  e.preventDefault();
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  held = { id: e.pointerId, part, y: e.clientY, box: props.box };
}

function drag(e: PointerEvent) {
  if (held === null || e.pointerId !== held.id) return;

  const { part, y, box } = held;
  const next = draggedBox(box, part, e.clientY - y, props.hourHeight);
  emit("change", next, part === "move" ? e.clientX : null);
}

function letGo(e: PointerEvent) {
  if (e.pointerId === held?.id) held = null;
}
</script>

<template>
  <div
    class="calendar-time-box"
    :style="place"
    aria-hidden="true"
    @pointermove="drag"
    @pointerup="letGo"
    @pointercancel="letGo"
    @lostpointercapture="letGo"
    @contextmenu.prevent
  >
    <div class="text" :class="{ tight: !text.isPadded }">
      <CalendarBoxText
        :title="times"
        times=""
        :lines="text.lines"
        :line-height="text.lineHeight"
      />
    </div>
    <div class="move" @pointerdown="grab('move', $event)" />
    <div class="handle start" @pointerdown="grab('start', $event)" />
    <div class="handle end" @pointerdown="grab('end', $event)" />
    <span class="dot start" />
    <span class="dot end" />
  </div>
</template>

<style scoped lang="scss">
.calendar-time-box {
  --column-width: calc((100cqw - var(--gutter)) / var(--days));

  position: absolute;
  // Over the columns, under their heads and the hours' labels.
  z-index: 1;
  top: calc(var(--head) + var(--from) * var(--hour));
  left: calc(var(--gutter) + var(--column) * var(--column-width));
  width: var(--column-width);
  height: calc(var(--length) * var(--hour));
  box-sizing: border-box;
  border: 2px solid var(--color-accent);
  border-radius: var(--radius-sm);
  // What it covers shows through.
  background: color-mix(in srgb, var(--color-accent) 25%, transparent);
  color: var(--color-text);
  pointer-events: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.text {
  padding: 1px 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;

  &.tight {
    padding-block: 0;
  }
}
.move,
.handle {
  position: absolute;
  pointer-events: auto;
  // Android scrolls and zooms nothing from a finger that lands here.
  touch-action: none;
  cursor: grab;
}
// A short box is taken from a little around it too.
.move {
  top: 50%;
  left: 0;
  width: 100%;
  height: max(100%, 2.75rem);
  transform: translateY(-50%);
}
// At most a quarter of the box each, so its middle moves it.
// Kept inside the day, past which nothing can be touched.
.handle {
  width: 2.75rem;
  height: 2.75rem;
  cursor: ns-resize;

  &.start {
    left: 0;
    top: max(
      calc(-1 * var(--from) * var(--hour)),
      calc(min(1.375rem, 25%) - 2.75rem)
    );
  }
  &.end {
    right: 0;
    top: min(
      calc(100% - min(1.375rem, 25%)),
      calc((24 - var(--from)) * var(--hour) - 2.75rem)
    );
  }
}
.dot {
  position: absolute;
  width: 0.75rem;
  height: 0.75rem;
  box-sizing: border-box;
  border: 2px solid var(--color-bg);
  border-radius: 50%;
  background: var(--color-accent);

  // On the edge, in the middle of its handle.
  &.start {
    // A little high, clear of the times under it.
    top: -0.625rem;
    left: 1rem;
  }
  &.end {
    bottom: -0.45rem;
    right: 1rem;
  }
}
</style>
