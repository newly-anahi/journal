<script setup lang="ts">
import { ref, watch } from "vue";

import PhoneNotSaved from "./PhoneNotSaved.vue";

// Under a text box. `stored` = the server has something of it.
const props = defineProps<{
  pending: boolean;
  failed: boolean;
  stored: boolean;
}>();

defineEmits<{ retry: [] }>();

// Something was saved while this box showed.
const saved = ref(false);
watch(
  () => props.pending,
  (pending, wasPending) => {
    if (wasPending && !pending) saved.value = true;
  },
);
</script>

<template>
  <div class="phone-save-status">
    <PhoneNotSaved v-if="failed" @retry="$emit('retry')" />
    <span v-else-if="pending">Saving...</span>
    <span v-else-if="saved && stored" role="status">Saved</span>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-save-status {
  @include p.note;
  min-height: 1.75rem;
  text-align: right;
}
</style>
