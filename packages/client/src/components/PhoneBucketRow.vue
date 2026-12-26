<script setup lang="ts">
import { computed } from "vue";

import type { BucketListItem } from "../api";
import PhoneDetailsRow from "./PhoneDetailsRow.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One bucket list item: a tick for today, its text opens it. Emits intent,
// owns no data.
// previousCount, when above zero, notes the completions on other days.
const props = defineProps<{
  item: BucketListItem;
  done: boolean;
  previousCount: number;
  saving: boolean;
  tickFailed: boolean;
  deleteFailed: boolean;
}>();

defineEmits<{
  toggle: [];
  remove: [];
  open: [];
  retryTick: [];
}>();

const before = computed(() => {
  if (props.previousCount === 0) return "";

  const times = props.previousCount === 1 ? "time" : "times";
  return `Done ${props.previousCount} ${times} before`;
});

// The name replaces the button's content for a screen reader, so it says it all.
const label = computed(() => {
  const description = props.item.description?.trim() ?? "";
  const parts = [`Edit ${props.item.text}`, description, before.value];
  return parts.filter((part) => part !== "").join(". ");
});
</script>

<template>
  <div class="phone-bucket-row">
    <PhoneDetailsRow
      :description="item.description"
      :location="item.location"
      :done="done"
      :label="label"
      @open="$emit('open')"
    >
      <template #start>
        <PhoneTick
          :checked="done"
          :label="item.text"
          :disabled="saving"
          @change="$emit('toggle')"
        />
      </template>
      {{ item.text }}
      <template v-if="before !== '' || saving" #below>
        <small v-if="before !== ''">{{ before }}</small>
        <small v-if="saving" role="status">Saving...</small>
      </template>
    </PhoneDetailsRow>
    <PhoneNotSaved v-if="tickFailed" @retry="$emit('retryTick')" />
    <PhoneNotSaved
      v-if="deleteFailed"
      message="Not deleted."
      @retry="$emit('remove')"
    />
  </div>
</template>
