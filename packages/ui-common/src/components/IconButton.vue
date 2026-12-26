<script setup lang="ts">
// Icon-only click target with a circular hover halo -- for actions where an
// icon alone (no label) is the whole button, e.g. a trash icon. Distinct
// from Button (labeled, rectangular). Attrs (including click listeners)
// fall through to the native button, same as Button.
withDefaults(defineProps<{ variant?: "default" | "danger" }>(), {
  variant: "default",
});
</script>

<template>
  <button class="icon-button" :class="variant" type="button">
    <slot />
  </button>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;

  // Rose, as it's tapped.
  @include r.phone {
    width: r.$touch-target;
    height: r.$touch-target;
    color: var(--color-accent-strong);

    &.danger {
      color: var(--color-danger);
    }
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  // A touch screen holds a hover until the next tap elsewhere.
  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: var(--color-surface-raised);
      color: var(--color-accent-strong);
    }

    &.danger:hover:not(:disabled) {
      background: var(--color-danger);
      color: var(--color-danger-ink);
    }
  }
}
</style>
