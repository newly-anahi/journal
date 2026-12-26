<script setup lang="ts">
import { computed } from "vue";

import { useLongPress } from "../composables/useLongPress";
import { formatDisplayDate } from "../dates";
import FavoriteMark from "./FavoriteMark.vue";

// One day of the month grid, as a button. A dot marks a written day, a flower a
// favorite one, an outline today. Held, a written day asks to be marked.
const props = defineProps<{
  date: string;
  written: boolean;
  favorite: boolean;
  today: boolean;
  muted?: boolean;
}>();

const emit = defineEmits<{ press: []; hold: [] }>();

const longPress = useLongPress({
  canHold: () => props.written,
  hold: () => emit("hold"),
  press: () => emit("press"),
});

const dayOfMonth = computed(() => Number(props.date.slice(-2)));

const label = computed(() => {
  const entry = props.written ? ", has an entry" : "";

  const favorite = props.favorite ? ", favorite" : "";

  return `${formatDisplayDate(props.date)}${entry}${favorite}`;
});
</script>

<template>
  <button
    type="button"
    class="day"
    :class="{ muted, today }"
    :aria-label="label"
    @pointerdown="longPress.onPointerDown"
    @pointermove="longPress.onPointerMove"
    @pointerup="longPress.onPointerUp"
    @pointercancel="longPress.onPointerCancel"
    @click="longPress.onClick"
  >
    <span>{{ dayOfMonth }}</span>
    <span class="under">
      <FavoriteMark v-if="favorite" filled :size="12" />
      <span v-else class="dot" :class="{ visible: written }" />
    </span>
  </button>
</template>

<style scoped lang="scss">
.day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: 44px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  cursor: pointer;

  &.muted {
    color: var(--color-text-muted);
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
  }

  &.today {
    border-color: var(--color-accent);
  }
}
// The dot's and the flower's place, so the number stays put.
.under {
  display: flex;
  align-items: center;
  height: 12px;
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--color-accent-strong);
  visibility: hidden;

  &.visible {
    visibility: visible;
  }
}
</style>
