<script setup lang="ts">
// What didn't load, and another try.
defineProps<{ message: string }>();

defineEmits<{ retry: [] }>();
</script>

<template>
  <div class="phone-load-failure" role="status">
    <span class="message">{{ message }}</span>
    <button type="button" class="retry" @click="$emit('retry')">
      Try again
    </button>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-load-failure {
  @include p.row;
  justify-content: space-between;
}
.message {
  min-width: 0;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;
}
.retry {
  @include p.link;
}
</style>
