<script setup lang="ts">
// Rows on a card, divided, under an optional heading with a link at its end.
defineProps<{ title?: string }>();
</script>

<template>
  <section class="section">
    <header v-if="title !== undefined || $slots.link" class="head">
      <h2 v-if="title !== undefined" class="title">{{ title }}</h2>
      <slot name="link" />
    </header>
    <div class="card">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 1rem 0 0.25rem 0.25rem;
}
.title {
  margin: 0;
  padding-bottom: 0.25rem;
  font-family: var(--font-serif);
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.2;
  color: var(--color-text);
}
.card {
  padding: 0 0.75rem;
  border: 1px solid var(--color-border-soft);
  border-radius: 14px;
  background: var(--color-surface-raised);

  // Deep: a row from a nested component is divided too.
  > :deep(*:not(:last-child)) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
</style>
