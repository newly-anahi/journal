<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";

import type { Entry } from "../api";
import { isFavorite } from "../composables/useEntries";
import { formatDisplayDate } from "../dates";
import type { FoundLine } from "../entrySearch";
import FavoriteMark from "./FavoriteMark.vue";

// One day's page in a list, the whole row opening it.
const props = defineProps<{ entry: Entry; line?: FoundLine }>();

defineEmits<{ open: [] }>();

const day = computed(() => formatDisplayDate(props.entry.entry_date));
</script>

<template>
  <ListRow class="phone-entry-row" opens @open="$emit('open')">
    <span class="day">
      {{ day }}
      <span
        v-if="isFavorite(entry.entry_date)"
        role="img"
        aria-label="favorite"
      >
        <FavoriteMark filled :size="14" />
      </span>
    </span>
    <template v-if="entry.name !== day || line" #below>
      <span v-if="entry.name !== day" class="name">{{ entry.name }}</span>
      <span v-if="line?.source !== undefined" class="source">
        {{ line.source }}
      </span>
      <span v-if="line" class="preview">{{ line.text }}</span>
    </template>
  </ListRow>
</template>

<style scoped lang="scss">
.day {
  font-weight: 600;
  font-size: 0.875rem;
}
// A picture that only says something, so not rose.
.day .favorite-mark {
  color: var(--color-flower);
}
.name {
  color: var(--color-text);
  font-size: 0.875rem;
}
.source {
  font-weight: 600;
}
.source,
.preview {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
