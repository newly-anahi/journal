<script setup lang="ts">
import type { TextPart } from "../eventDescription";

// Someone else's text, its links tappable. Only ever interpolated.
defineProps<{ parts: TextPart[] }>();
</script>

<template>
  <span class="linked-text">
    <template v-for="(part, i) in parts" :key="i">
      <a
        v-if="part.href !== undefined"
        :href="part.href"
        target="_blank"
        rel="noopener noreferrer"
        >{{ part.text }}</a
      >
      <template v-else>{{ part.text }}</template>
    </template>
  </span>
</template>

<style scoped lang="scss">
a {
  color: var(--color-accent-strong);
}
</style>
