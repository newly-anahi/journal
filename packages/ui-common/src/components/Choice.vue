<script setup lang="ts" generic="T extends string | number | undefined">
import { type Component, useId } from "vue";

import Icon from "./Icon.vue";

// Pick one of a few, in equal parts.
defineProps<{
  /** A picker one holds the `picker` slot in place of its radio. */
  options: {
    value: T;
    label: string;
    icon?: Component;
    isPicker?: boolean;
  }[];
  /** The group's accessible name. */
  label: string;
}>();

const model = defineModel<T>({ required: true });

const name = useId();
</script>

<template>
  <div
    class="choice"
    :class="{ icons: options.some((option) => option.icon !== undefined) }"
    role="radiogroup"
    :aria-label="label"
  >
    <component
      :is="option.isPicker ? 'div' : 'label'"
      v-for="option in options"
      :key="String(option.value)"
      class="option"
      :class="{
        picker: option.isPicker,
        picked: option.isPicker && model === option.value,
      }"
    >
      <slot v-if="option.isPicker" name="picker" />
      <input
        v-else
        type="radio"
        :name="name"
        :checked="model === option.value"
        @change="model = option.value"
      />
      <Icon v-if="option.icon" :icon="option.icon" :size="20" />
      <span>{{ option.label }}</span>
    </component>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.choice {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  border: 1px solid var(--color-border-soft);
  border-radius: 999px;
  background: var(--color-surface-raised);
  color: var(--color-text);

  &.icons {
    border-radius: 14px;
  }
}
.option {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: r.$touch-target;
  padding: 0.25rem 0;
  border-radius: inherit;
  font-size: 0.8125rem;
  text-align: center;
  overflow-wrap: anywhere;
  cursor: pointer;

  // As a button is pressed.
  &:active {
    opacity: 0.6;
  }

  &:has(input:checked),
  &.picked {
    background: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;
  }

  &:has(input:focus-visible) {
    outline: 2px solid var(--color-accent-strong);
    outline-offset: 1px;
  }
}
// A date input shows its ring on a tap too.
@media (hover: none) {
  .option.picker:has(input:focus-visible) {
    outline: none;
  }
}
// Hidden to the eye, not to the keyboard or a screen reader.
input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  opacity: 0;
}
</style>
