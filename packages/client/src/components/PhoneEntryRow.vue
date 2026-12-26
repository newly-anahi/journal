<script setup lang="ts">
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
  <button type="button" class="phone-entry-row" @click="$emit('open')">
    <span class="body">
      <span class="day">
        {{ day }}
        <span v-if="isFavorite(entry)" role="img" aria-label="favorite">
          <FavoriteMark filled :size="14" />
        </span>
      </span>
      <span v-if="entry.name !== day" class="name">{{ entry.name }}</span>
      <span v-if="line?.source !== undefined" class="source">
        {{ line.source }}
      </span>
      <span v-if="line" class="preview">{{ line.text }}</span>
    </span>
    <span class="chevron" aria-hidden="true">&#8250;</span>
  </button>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-entry-row {
  @include p.bare;
  @include p.row;
  padding-block: 0.5rem;
}
.body {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 0.125rem;
  min-width: 0;
}
.day {
  font-weight: 600;
  font-size: 0.875rem;
}
.name {
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
.source {
  font-weight: 600;
}
.source,
.preview {
  @include p.note;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chevron {
  @include p.chevron;
}
</style>
