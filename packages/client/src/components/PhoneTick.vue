<script setup lang="ts">
// A row's checkbox, square for a todo and round for a habit.
const props = defineProps<{
  checked: boolean;
  label: string;
  round?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ change: [checked: boolean] }>();

// The box follows `checked` alone, so a tap shows once that changes.
function onChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const next = input.checked;
  input.checked = props.checked;

  emit("change", next);
}
</script>

<template>
  <label class="phone-tick">
    <input
      type="checkbox"
      class="box"
      :class="{ round: props.round }"
      :checked="props.checked"
      :disabled="props.disabled"
      :aria-label="props.label"
      @change="onChange"
    />
  </label>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.phone-tick {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: r.$touch-target;
  min-height: 48px;
  margin: 0 -0.75rem 0 -0.75rem;
  cursor: pointer;

  // As a button is pressed.
  &:active:has(.box:not(:disabled)) {
    opacity: 0.6;
  }
}
.box {
  appearance: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  margin: 0;
  border: 2px solid var(--color-accent);
  border-radius: 6px;
  cursor: pointer;

  &.round {
    border-radius: 50%;
  }

  &:checked {
    background: var(--color-accent);

    &::after {
      content: "\2713";
      color: var(--color-accent-ink);
      font-size: 0.875rem;
      line-height: 1;
    }
  }
}
</style>
