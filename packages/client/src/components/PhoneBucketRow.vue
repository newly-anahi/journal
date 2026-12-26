<script setup lang="ts">
import { computed } from "vue";

import type { BucketListItem } from "../api";
import { doneBefore, isDoneOn } from "../bucketDay";
import { bucketTicks, useBucketList } from "../composables/useBucketList";
import PhoneDetailsRow from "./PhoneDetailsRow.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One bucket list item on a day: a tick for `date`, its text opens it.
const props = defineProps<{ item: BucketListItem; date: string }>();

defineEmits<{ open: [] }>();

const { retryRemove, isDeleteFailed } = useBucketList();

const done = computed(() => isDoneOn(props.item, props.date));
const before = computed(() => doneBefore(props.item, props.date));

// ============= Tick =============

const key = computed(() => `${props.item.id}/${props.date}`);
const tickFailed = computed(() => bucketTicks.errorOf(key.value) !== null);
// The tick hasn't reached the server.
const saving = computed(
  () => bucketTicks.get(key.value) !== undefined && !tickFailed.value,
);

function toggle() {
  bucketTicks.schedule(key.value, !done.value);
  return bucketTicks.flush(key.value);
}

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
          @change="toggle"
        />
      </template>
      {{ item.text }}
      <template v-if="before !== '' || saving" #below>
        <small v-if="before !== ''">{{ before }}</small>
        <small v-if="saving" role="status">Saving...</small>
      </template>
    </PhoneDetailsRow>
    <PhoneNotSaved v-if="tickFailed" @retry="bucketTicks.flush(key)" />
    <PhoneNotSaved
      v-if="isDeleteFailed(item.id)"
      message="Not deleted."
      @retry="retryRemove(item.id)"
    />
  </div>
</template>
