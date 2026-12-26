<script setup lang="ts">
// "+ Add a ...": one tap asks to add.
defineProps<{ label: string }>();

defineEmits<{ add: [] }>();
</script>

<template>
  <button type="button" class="add-row" @click="$emit('add')">
    <span class="plus" aria-hidden="true">+</span>
    <span>{{ label }}</span>
  </button>
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;

.add-row {
  @include m.bare;
  @include m.row;
  color: var(--color-text-muted);
}
.plus {
  width: 22px;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
  text-align: center;
}
</style>
