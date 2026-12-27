<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";

import MapLink from "./MapLink.vue";

// A row that opens, with its description's first line and its map link.
// Slots are ListRow's: `below` adds lines.
const props = defineProps<{
  description: string | null;
  location: string | null;
  done?: boolean;
  holdable?: boolean;
  held?: boolean;
  quiet?: boolean;
}>();

defineEmits<{ open: []; hold: [] }>();

const firstLines = computed(() => props.description?.trim() ?? "");
const place = computed(() => props.location?.trim() ?? "");
</script>

<template>
  <div class="phone-details-row">
    <ListRow
      opens
      :done="done"
      :holdable="holdable"
      :held="held"
      :quiet="quiet"
      @open="$emit('open')"
      @hold="$emit('hold')"
    >
      <template #start>
        <slot name="start" />
      </template>
      <slot />
      <template v-if="firstLines !== '' || $slots.below" #below>
        <span v-if="firstLines !== ''" class="description">
          {{ firstLines }}
        </span>
        <slot name="below" />
      </template>
      <template v-if="$slots.note" #note>
        <slot name="note" />
      </template>
    </ListRow>
    <MapLink v-if="place !== ''" :location="place" />
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The first line only, cut with an ellipsis.
.description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
  white-space: pre-line;
}
// Starts where the text does: past the tick, its margins and the row's gap.
.map-link {
  margin-left: calc(#{r.$touch-target} - 0.75rem);
}
</style>
