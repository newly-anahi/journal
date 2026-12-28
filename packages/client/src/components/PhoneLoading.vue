<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

// "Loading..." for a screen not in yet. A faster load says nothing.
const LOADING_AFTER_MS = 400;

const isSlow = ref(false);
const timer = setTimeout(() => (isSlow.value = true), LOADING_AFTER_MS);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <p v-if="isSlow" class="phone-loading" role="status">Loading...</p>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-loading {
  @include p.screen-note;
}
</style>
