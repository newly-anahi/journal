<script setup lang="ts">
import { Icon } from "@journal/ui-common";
import { Flower2 } from "lucide-vue-next";

// The mark of a favorite day, outlined where the day could be one.
defineProps<{ filled?: boolean; size: number }>();
</script>

<template>
  <span class="favorite-mark" aria-hidden="true">
    <Icon
      :icon="Flower2"
      :size="size"
      :fill="filled ? 'currentColor' : 'none'"
    />
  </span>
</template>

<style scoped lang="scss">
.favorite-mark {
  display: inline-flex;
  vertical-align: middle;
  color: var(--color-accent);
}
</style>
