<script setup lang="ts">
import { computed } from "vue";

import { useLongPress } from "../composables/useLongPress";

// One row: a start, a title with lines below, a note, an end.
// With `opens`, the text and note are a button with a chevron.
const props = defineProps<{
  opens?: boolean;
  /** Strikes the title through, never the lines below. */
  done?: boolean;
  /** A long press on the text emits `hold`, and doesn't open. With `opens`. */
  holdable?: boolean;
  /** Stands out: filled, bold, and read as held. */
  held?: boolean;
  /** The title stands back, for another row to stand out. */
  quiet?: boolean;
}>();

const emit = defineEmits<{ open: []; hold: [] }>();

function onClick() {
  if (props.opens) emit("open");
}

const longPress = useLongPress({ hold: () => emit("hold"), press: onClick });
// A row that can't be held takes a slow tap as any other.
const mainEvents = computed(() => {
  if (!props.holdable) return { click: onClick };

  return {
    pointerdown: longPress.onPointerDown,
    pointermove: longPress.onPointerMove,
    pointerup: longPress.onPointerUp,
    pointercancel: longPress.onPointerCancel,
    click: longPress.onClick,
    // A phone's long press asks for a menu.
    contextmenu: (e: Event) => e.preventDefault(),
  };
});
</script>

<template>
  <div class="list-row" :class="{ held, quiet }">
    <slot name="start" />
    <component
      :is="opens ? 'button' : 'div'"
      class="main"
      :class="{ holdable }"
      :type="opens ? 'button' : undefined"
      v-on="mainEvents"
    >
      <span class="text">
        <span class="title" :class="{ done }"><slot /></span>
        <span v-if="held" class="held-label">Held</span>
        <span v-if="$slots.below" class="below"><slot name="below" /></span>
      </span>
      <span v-if="$slots.note" class="note"><slot name="note" /></span>
      <span v-if="opens" class="chevron" aria-hidden="true">&#8250;</span>
    </component>
    <slot name="end" />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;

.list-row {
  @include m.row;
}
.main {
  @include m.bare;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;
  cursor: inherit;
}
button.main {
  cursor: pointer;
}
.text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.title.done {
  color: var(--color-text-muted);
  text-decoration: line-through;
}
.main.holdable {
  user-select: none;
  -webkit-touch-callout: none;
}
.list-row.held {
  position: relative;
  isolation: isolate;

  // Past the row, so a start that hangs out of it is filled too.
  &::before {
    content: "";
    position: absolute;
    inset: 0 -0.5rem;
    z-index: -1;
    border-radius: var(--radius-sm);
    background: var(--color-border-soft);
  }

  // Bold by stroke: a heavier font is wider, and could wrap the title.
  .title {
    -webkit-text-stroke: 0.03em currentColor;
  }
}
.list-row.quiet .title {
  color: var(--color-text-muted);
}
// Off screen, for a screen reader.
.held-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.below {
  @include m.note;
  display: flex;
  flex-direction: column;
}
// Wraps inside its half, so the title keeps the other.
.note {
  @include m.note;
  max-width: 50%;
  text-align: right;
}
.chevron {
  flex-shrink: 0;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
}
</style>
