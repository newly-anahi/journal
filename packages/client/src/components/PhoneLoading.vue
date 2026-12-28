<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

import { usePage } from "../composables/usePage";

// "Loading..." for a screen not in yet. A faster load says nothing.
const LOADING_AFTER_MS = 400;

// A page swiped to says which it is meanwhile.
const { name } = usePage();
const isSlow = ref(false);
const timer = setTimeout(() => (isSlow.value = true), LOADING_AFTER_MS);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <p v-if="name !== null" class="phone-loading">{{ name }}</p>
  <p v-if="isSlow" class="phone-loading" role="status">Loading...</p>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-loading {
  @include p.screen-note;
}
</style>
