<script setup lang="ts">
import { ListRow } from "@journal/ui-common";

import type { FoundLine } from "../entrySearch";

// One note in a list by its name, the whole row opening it.
defineProps<{ name: string; line?: FoundLine }>();

defineEmits<{ open: [] }>();
</script>

<template>
  <ListRow class="phone-note-row" opens @open="$emit('open')">
    <span class="name">{{ name }}</span>
    <template v-if="line" #below>
      <span class="preview">{{ line.text }}</span>
    </template>
  </ListRow>
</template>

<style scoped lang="scss">
.name,
.preview {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
