<script setup lang="ts">
// On or off.
const props = defineProps<{
  checked: boolean;
  /** Its accessible name. */
  label: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ change: [checked: boolean] }>();

// The knob follows `checked` alone, so a tap shows once that changes.
function onChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const next = input.checked;
  input.checked = props.checked;

  emit("change", next);
}
</script>

<template>
  <label class="switch">
    <input
      type="checkbox"
      role="switch"
      class="pill"
      :checked="checked"
      :disabled="disabled"
      :aria-label="label"
      @change="onChange"
    />
  </label>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.switch {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  min-width: r.$touch-target;
  min-height: r.$touch-target;
  cursor: pointer;

  // As a button is pressed.
  &:active:has(.pill:not(:disabled)) {
    opacity: 0.6;
  }
}
.pill {
  appearance: none;
  display: flex;
  align-items: center;
  width: 2.5rem;
  height: 1.5rem;
  margin: 0;
  padding: 0.125rem;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: var(--color-border-soft);
  cursor: pointer;

  &::after {
    content: "";
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    background: var(--color-surface-raised);
    transition: translate 0.15s;
  }

  &:checked {
    border-color: var(--color-accent);
    background: var(--color-accent);

    &::after {
      translate: 1rem;
    }
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}
</style>
