<script setup lang="ts">
import { Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";

import type { BucketListItem } from "../api";
import PhoneTick from "./PhoneTick.vue";

// One bucket list item: a tick for today, its text opens its tags. Emits intent,
// owns no data.
// previousCount, when above zero, notes the completions on other days.
defineProps<{
  item: BucketListItem;
  done: boolean;
  previousCount: number;
  saving: boolean;
  tagNames: string[];
}>();

defineEmits<{ toggle: []; remove: []; open: [] }>();
</script>

<template>
  <div class="phone-bucket-row">
    <PhoneTick
      :checked="done"
      :label="item.text"
      :disabled="saving"
      @change="$emit('toggle')"
    />
    <button
      type="button"
      class="text"
      :class="{ done }"
      :aria-label="`Tags for ${item.text}`"
      @click="$emit('open')"
    >
      {{ item.text }}
      <small v-if="tagNames.length > 0" class="below">
        {{ tagNames.join(", ") }}
      </small>
      <small v-if="previousCount > 0" class="below">
        Done {{ previousCount }} {{ previousCount === 1 ? "time" : "times" }}
        before
      </small>
    </button>
    <Confirm title="Delete this item?" confirm-label="Delete" variant="danger">
      <IconButton
        variant="danger"
        :aria-label="`Delete ${item.text}`"
        @click="$emit('remove')"
      >
        <Icon :icon="Trash2" :size="15" />
      </IconButton>
    </Confirm>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-bucket-row {
  @include p.row;
}
.text {
  @include p.bare;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
    text-decoration: line-through;
  }
}
.below {
  @include p.note;
  display: block;
}
</style>
