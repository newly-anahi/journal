<script setup lang="ts">
import { AddRow, PickDialog, Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { BucketListItem } from "../api";
import { doneBefore, isDoneOn } from "../bucketDay";
import { bucketTicks, useBucketList } from "../composables/useBucketList";
import { useSectionLoad } from "../composables/useSectionLoad";
import { sortBucketItems } from "../sort";
import PhoneBucketDialog from "./PhoneBucketDialog.vue";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// What a day did off the bucket list. Only today offers to add to it.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { items, loaded, loadBucketList } = useBucketList();
const { failure, retry } = useSectionLoad(loaded, loadBucketList, () =>
  emit("settled"),
);

const isToday = computed(() => props.date === props.today);
const sorted = computed(() => sortBucketItems(items.value));

// One just picked shows before the server answers.
const isListed = (item: BucketListItem) => {
  const ticked = bucketTicks.get(`${item.id}/${props.date}`) === true;

  return ticked || isDoneOn(item, props.date);
};
const rows = computed(() => sorted.value.filter(isListed));
const choices = computed(() =>
  sorted.value
    .filter((item) => !isListed(item))
    .map((item) => {
      const note = doneBefore(item, props.date);

      return { id: item.id, label: item.text, ...(note !== "" && { note }) };
    }),
);
const shown = computed(
  () =>
    isToday.value ||
    !props.ready ||
    rows.value.length > 0 ||
    failure.value !== null,
);

const choosing = ref(false);
// Whether the dialog for a new item is open.
const adding = ref(false);
// The item as opened: one deleted meanwhile keeps its dialog.
const opened = ref<BucketListItem | null>(null);

function pick(id: string) {
  choosing.value = false;

  const key = `${id}/${props.date}`;
  bucketTicks.schedule(key, true);
  return bucketTicks.flush(key);
}
</script>

<template>
  <div class="phone-day-bucket">
    <Section v-if="shown" title="Bucket list">
      <template v-if="isToday" #link>
        <RouterLink
          :to="{
            name: 'phone-lists',
            query: { list: 'bucket', from: 'day' },
          }"
          class="link"
        >
          All items
        </RouterLink>
      </template>
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="failure !== null"
          :message="`The bucket list didn't load: ${failure}`"
          :retry="retry"
        />
        <template v-else>
          <PhoneBucketRow
            v-for="item in rows"
            :key="item.id"
            :item="item"
            :date="date"
            @open="opened = item"
          />
          <template v-if="isToday">
            <AddRow
              v-if="items.length === 0"
              label="Add to your bucket list"
              @add="adding = true"
            />
            <AddRow
              v-else-if="choices.length > 0"
              label="Something from the bucket list"
              @add="choosing = true"
            />
          </template>
        </template>
      </template>
    </Section>

    <PickDialog
      v-if="choosing"
      title="Something from the bucket list"
      :options="choices"
      @pick="pick"
      @close="choosing = false"
    />
    <PhoneBucketDialog v-if="adding" @close="adding = false" />
    <PhoneBucketDialog
      v-if="opened"
      :key="opened.id"
      :item="opened"
      @close="opened = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.link {
  @include p.link;
}
</style>
