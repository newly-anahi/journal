<script setup lang="ts">
import { watch } from "vue";

import PhoneEmptyNote from "./PhoneEmptyNote.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// A list's frame: that it didn't load, "Loading...", or the slot, with `empty`
// under a sprout when it holds nothing. `ready` says once it's in.
const props = defineProps<{
  loaded: boolean;
  error: string | null;
  /** What didn't load, to start a sentence. */
  name: string;
  retry: () => unknown;
  isEmpty: boolean;
  empty: string;
}>();

const emit = defineEmits<{ ready: [] }>();

watch(
  () => props.loaded,
  (loaded) => {
    if (loaded) emit("ready");
  },
  { immediate: true },
);
</script>

<template>
  <div class="phone-list">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`${name} didn't load: ${error}`"
      :retry="retry"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <template v-else>
      <slot />
      <PhoneEmptyNote v-if="isEmpty">{{ empty }}</PhoneEmptyNote>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.note {
  @include p.screen-note;
}
</style>
