<script setup lang="ts">
// Attrs (including click listeners) fall through to the native button.
withDefaults(
  defineProps<{
    variant?: "default" | "accent" | "danger";
  }>(),
  { variant: "default" },
);
</script>

<template>
  <button class="button" :class="variant" type="button">
    <slot />
  </button>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-family: var(--font-sans);
  cursor: pointer;

  @include r.phone {
    min-height: r.$touch-target;
  }

  // A touch screen holds a hover until the next tap elsewhere.
  @media (hover: hover) {
    &:hover:not(:disabled) {
      border-color: var(--color-accent);
      color: var(--color-accent-strong);
    }
  }

  &:disabled {
    border-color: var(--color-border-soft);
    background: transparent;
    color: var(--color-text-muted);
    cursor: not-allowed;
  }

  &.accent {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: var(--color-accent-hover);
        border-color: var(--color-accent-hover);
      }
    }

    &:disabled {
      background: var(--color-border-soft);
      border-color: var(--color-border-soft);
      color: var(--color-text-muted);
    }
  }

  &.danger {
    border-color: var(--color-danger);
    color: var(--color-danger);

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: var(--color-danger);
        color: var(--color-danger-ink);
      }
    }

    &:disabled {
      border-color: var(--color-border-soft);
      color: var(--color-text-muted);
    }
  }
}
</style>
