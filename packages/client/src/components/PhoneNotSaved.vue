<script setup lang="ts">
import RetryButton from "./RetryButton.vue";

// Under what failed to save, or to delete.
withDefaults(defineProps<{ message?: string }>(), { message: "Not saved." });

defineEmits<{ retry: [] }>();
</script>

<template>
  <p class="phone-not-saved" role="status">
    <span>{{ message }}</span>
    <RetryButton @click="$emit('retry')" />
  </p>
</template>

<style scoped lang="scss">
.phone-not-saved {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0;
  color: var(--color-text);
  font-size: 0.8125rem;
}
</style>
