<script setup lang="ts">
import { ref } from "vue";

// What didn't load, and another try. A function, not an emit: its end is awaited.
const props = defineProps<{ message: string; retry: () => unknown }>();

const retrying = ref(false);

async function tryAgain() {
  retrying.value = true;
  try {
    await props.retry();
  } finally {
    retrying.value = false;
  }
}
</script>

<template>
  <div class="phone-load-failure" role="status">
    <span class="message">{{ retrying ? "Loading..." : message }}</span>
    <button v-if="!retrying" type="button" class="retry" @click="tryAgain">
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
