<script setup lang="ts">
// Attrs (including click listeners, or href/download for the `a` variant)
// fall through to whichever root element is actually rendered.
withDefaults(
  defineProps<{
    variant?: "default" | "accent" | "danger";
    // Bootstrap's .btn applies to both <button> and <a> -- same here, for
    // cases like a download link that needs to look like a button.
    as?: "button" | "a";
    // Full-width, centered, raised background -- a sidebar-footer-style
    // button (e.g. ThemeToggle). Orthogonal to variant, so it composes with
    // any of them instead of being its own variant value.
    block?: boolean;
  }>(),
  { variant: "default", as: "button", block: false },
);
</script>

<template>
  <a v-if="as === 'a'" class="button" :class="[variant, { block }]"><slot /></a>
  <button v-else class="button" :class="[variant, { block }]" type="button">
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

  &:hover {
    border-color: var(--color-accent);
    color: var(--color-accent-strong);
  }

  &.accent {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;

    &:hover {
      background: var(--color-accent-hover);
      border-color: var(--color-accent-hover);
    }
  }

  &.danger {
    border-color: var(--color-danger);
    color: var(--color-danger);

    &:hover {
      background: var(--color-danger);
      color: var(--color-danger-ink);
    }
  }

  &.block {
    width: 100%;
    justify-content: center;
    background: var(--color-surface-raised);
    font-size: 0.8125rem;
  }
}
</style>
