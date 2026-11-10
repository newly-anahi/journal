<script setup lang="ts">
withDefaults(defineProps<{ width?: string }>(), { width: "260px" });
</script>

<template>
  <aside class="sidebar" :style="{ '--sidebar-width': width }">
    <div class="sidebar-content">
      <slot />
    </div>
    <div v-if="$slots.footer" class="sidebar-footer">
      <slot name="footer" />
    </div>
  </aside>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.sidebar {
  flex-shrink: 0;
  width: var(--sidebar-width);
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);
  font-family: var(--font-sans);

  // On a phone the sidebar is a whole screen of its own.
  @include r.phone {
    width: 100%;
    border-right: none;
  }

  .sidebar-content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: calc(1rem + env(safe-area-inset-top)) 1rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .sidebar-footer {
    flex-shrink: 0;
    padding: 1rem 1rem calc(1rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--color-border);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
}
</style>
