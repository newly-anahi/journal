<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";

import type { Entry } from "../api";
import { isFavorite } from "../composables/useEntries";
import { useToday } from "../composables/useToday";
import { formatDisplayDate, formatHeaderDay } from "../dates";
import type { FoundLine } from "../entrySearch";
import RoseIcon from "./RoseIcon.vue";

// One day's page in a list, the whole row opening it.
const props = defineProps<{ entry: Entry; line?: FoundLine }>();

defineEmits<{ open: [] }>();

const today = useToday();
const day = computed(() =>
  formatHeaderDay(props.entry.entry_date, today.value),
);
// A page without a name of its own is stored as this.
const defaultName = computed(() => formatDisplayDate(props.entry.entry_date));
</script>

<template>
  <ListRow class="phone-entry-row" opens @open="$emit('open')">
    <span class="day">
      {{ day }}
      <span
        v-if="isFavorite(entry.entry_date)"
        class="favorite"
        role="img"
        aria-label="favorite"
      >
        <RoseIcon name="rose" :size="16" />
      </span>
    </span>
    <template v-if="entry.name !== defaultName || line" #below>
      <span v-if="entry.name !== defaultName" class="name">{{
        entry.name
      }}</span>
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
.favorite {
  color: var(--color-special);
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
