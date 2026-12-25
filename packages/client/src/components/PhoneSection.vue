<script setup lang="ts">
// A part of a screen: its heading, a link at the end of it, its rows on a card.
defineProps<{ title: string }>();
</script>

<template>
  <section class="phone-section">
    <header class="head">
      <h2 class="title">{{ title }}</h2>
      <slot name="link" />
    </header>
    <div class="card">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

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
  @include p.card;

  > :slotted(:not(:last-child)) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
</style>
