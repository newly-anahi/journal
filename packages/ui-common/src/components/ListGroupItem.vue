<script setup lang="ts">
// Attrs (including click listeners) fall through to the native <li>.
defineProps<{ active?: boolean }>();
</script>

<template>
  <li class="list-group-item" :class="{ active }">
    <slot />
  </li>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.list-group-item {
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius-sm);
  cursor: pointer;
  color: var(--color-text-muted);
  font-size: 0.875rem;

  @include r.phone {
    display: flex;
    align-items: center;
    min-height: r.$touch-target;
  }

  &:hover {
    background: var(--color-surface-raised);
  }

  &.active {
    background: var(--color-surface-raised);
    color: var(--color-text);
    font-weight: 600;
    box-shadow: inset 2px 0 0 var(--color-accent);
  }
}
</style>
