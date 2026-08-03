<script setup lang="ts">
// A small pill-shaped clickable label -- tag assignment, filtering, and
// similar "chip" affordances. Attrs (click listeners) fall through to the
// native button, same as Clickable/IconButton.
withDefaults(defineProps<{ active?: boolean; ghost?: boolean }>(), {
  active: false,
  ghost: false,
});
</script>

<template>
  <button class="tag-chip" :class="{ active, ghost }" type="button">
    <slot />
  </button>
</template>

<style scoped lang="scss">
.tag-chip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  font: inherit;
  font-size: 0.75rem;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--color-border-soft);
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;

  &.ghost {
    border-style: dashed;
    opacity: 0.7;
  }

  &.active {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-surface);
  }
}
</style>
