<script setup lang="ts">
import RoseIcon from "./RoseIcon.vue";

// What a whole empty list or search says, under a sprout.
</script>

<template>
  <div class="phone-empty-note">
    <RoseIcon name="sprout" :size="48" />
    <p class="text"><slot /></p>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-empty-note {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding-block: 0.75rem;
  color: var(--color-text-muted);
  text-align: center;
}
.text {
  @include p.note;
  margin: 0;
}
</style>
