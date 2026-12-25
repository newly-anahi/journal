<script setup lang="ts">
// Under what failed to save.
defineEmits<{ retry: [] }>();
</script>

<template>
  <p class="phone-not-saved" role="status">
    <span>Not saved.</span>
    <button type="button" class="retry" @click="$emit('retry')">
      Try again
    </button>
  </p>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-not-saved {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0;
  color: var(--color-text);
  font-size: 0.8125rem;
}
.retry {
  @include p.link;
}
</style>
