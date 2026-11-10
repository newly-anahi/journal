<script setup lang="ts">
defineProps<{ title: string }>();
</script>

<template>
  <div class="auth-page">
    <div class="auth-card">
      <h1>{{ title }}</h1>
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/mixins" as m;

.auth-page {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  font-family: var(--font-sans);
  color: var(--color-text);
}
.auth-card {
  width: 100%;
  max-width: 24rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  @include m.card(1.5rem);

  h1 {
    font-family: var(--font-serif);
    font-size: 1.5rem;
    margin: 0;
  }
}
</style>
