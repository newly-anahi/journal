<script setup lang="ts">
import { computed } from "vue";

import bloom from "../icons/bloom.svg?raw";
import bud from "../icons/bud.svg?raw";
import petal from "../icons/petal.svg?raw";
import roseOutline from "../icons/rose-outline.svg?raw";
import rose from "../icons/rose.svg?raw";
import seed from "../icons/seed.svg?raw";
import sprig from "../icons/sprig.svg?raw";
import sprout from "../icons/sprout.svg?raw";

const DRAWINGS = {
  seed,
  bud,
  bloom,
  petal,
  rose,
  "rose-outline": roseOutline,
  sprig,
  sprout,
};

// One of the journal's own drawings, in the text's colour. Each is a file in
// `icons/`. Hidden from screen readers: what's beside it says the meaning.
const props = defineProps<{ name: keyof typeof DRAWINGS; size: number }>();

const box = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
}));
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- the app's own files, inlined -->
  <span
    class="rose-icon"
    aria-hidden="true"
    :style="box"
    v-html="DRAWINGS[name]"
  />
</template>

<style scoped lang="scss">
.rose-icon {
  display: inline-block;
  flex-shrink: 0;
  line-height: 0;
  vertical-align: middle;

  :deep(svg) {
    width: 100%;
    height: 100%;
  }
}
</style>
