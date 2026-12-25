<script setup lang="ts">
import { Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed } from "vue";

import type { BucketListItem } from "../api";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One bucket list item: a tick for today, its text opens its tags. Emits intent,
// owns no data.
// previousCount, when above zero, notes the completions on other days.
const props = defineProps<{
  item: BucketListItem;
  done: boolean;
  previousCount: number;
  saving: boolean;
  tagNames: string[];
  /** A tag tap failed. */
  failed: boolean;
  tickFailed: boolean;
  deleteFailed: boolean;
}>();

defineEmits<{
  toggle: [];
  remove: [];
  open: [];
  retry: [];
  retryTick: [];
}>();

const before = computed(() => {
  if (props.previousCount === 0) return "";

  const times = props.previousCount === 1 ? "time" : "times";
  return `Done ${props.previousCount} ${times} before`;
});

// The name replaces the button's content for a screen reader, so it says it all.
const label = computed(() => {
  const parts = [
    `Tags for ${props.item.text}`,
    props.tagNames.join(", "),
    before.value,
  ];
  return parts.filter((part) => part !== "").join(". ");
});
</script>

<template>
  <div class="phone-bucket-row">
    <div class="line">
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
        :aria-label="label"
        @click="$emit('open')"
      >
        <span class="body">
          {{ item.text }}
          <small v-if="tagNames.length > 0" class="below">
            {{ tagNames.join(", ") }}
          </small>
          <small v-if="before !== ''" class="below">{{ before }}</small>
          <small v-if="saving" class="below" role="status">Saving...</small>
        </span>
        <span class="chevron" aria-hidden="true">&#8250;</span>
      </button>
      <Confirm
        title="Delete this item?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton
          variant="danger"
          :aria-label="`Delete ${item.text}`"
          @click="$emit('remove')"
        >
          <Icon :icon="Trash2" :size="15" />
        </IconButton>
      </Confirm>
    </div>
    <PhoneNotSaved v-if="failed" @retry="$emit('retry')" />
    <PhoneNotSaved v-if="tickFailed" @retry="$emit('retryTick')" />
    <PhoneNotSaved
      v-if="deleteFailed"
      message="Not deleted."
      @retry="$emit('remove')"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.line {
  @include p.row;
}
.text {
  @include p.bare;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
  }
}
.body {
  flex: 1;
  min-width: 0;
}
.done .body {
  text-decoration: line-through;
}
.chevron {
  @include p.chevron;
}
.below {
  @include p.note;
  display: block;
}
</style>
