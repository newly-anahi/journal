<script setup lang="ts">
// A native audio control over any playable URL (an object URL, a remote src).
defineProps<{ src: string; autoplay?: boolean }>();
</script>

<template>
  <audio
    class="audio-player"
    data-own-swipe
    :src="src"
    :autoplay="autoplay"
    controls
    preload="metadata"
  />
</template>

<style scoped lang="scss">
.audio-player {
  width: 100%;
}
</style>
