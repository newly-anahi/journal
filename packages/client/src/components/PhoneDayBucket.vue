<script setup lang="ts">
import { AddRow, PickDialog } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { BucketListItem } from "../api";
import { doneBefore, isDoneOn } from "../bucketDay";
import { bucketTicks, useBucketList } from "../composables/useBucketList";
import { useKeptRows } from "../composables/useKeptRows";
import { useSectionLoad } from "../composables/useSectionLoad";
import { sortBucketItems } from "../sort";
import PhoneBucketDialog from "./PhoneBucketDialog.vue";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneDaySection from "./PhoneDaySection.vue";

// What a day did off the bucket list. Only today offers to add to it.
// A past day keeps a row unticked on it.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { items, loaded, loadBucketList } = useBucketList();
const { failure, retry } = useSectionLoad(loaded, loadBucketList, () =>
  emit("settled"),
);

const isToday = computed(() => props.date === props.today);
const sorted = computed(() => sortBucketItems(items.value, props.date));

// One just picked shows before the server answers.
const isListed = (item: BucketListItem) => {
  const ticked = bucketTicks.get(`${item.id}/${props.date}`) === true;

  return ticked || isDoneOn(item, props.date);
};
const rows = useKeptRows(
  !isToday.value,
  (kept) => sorted.value.filter((item) => isListed(item) || kept.has(item.id)),
  (item) => item.id,
);
const choices = computed(() =>
  sorted.value
    .filter((item) => !isListed(item))
    .map((item) => {
      const note = doneBefore(item, props.date);

      return { id: item.id, label: item.text, ...(note !== "" && { note }) };
    }),
);
const choosing = ref(false);
// Whether the dialog for a new item is open.
const adding = ref(false);
// The same, for one done on the day and not on the list yet.
const addingDone = ref(false);
// The item as opened: one deleted meanwhile keeps its dialog.
const opened = ref<BucketListItem | null>(null);

function addDone() {
  choosing.value = false;
  addingDone.value = true;
}

function pick(id: string) {
  choosing.value = false;

  const key = `${id}/${props.date}`;
  bucketTicks.schedule(key, true);
  return bucketTicks.flush(key);
}
</script>

<template>
  <div class="phone-day-bucket">
    <PhoneDaySection
      title="Bucket list"
      all="All items"
      list="bucket"
      :is-today="isToday"
      :ready="ready"
      :is-empty="rows.length === 0"
      :failure="
        failure === null ? null : `The bucket list didn't load: ${failure}`
      "
      :retry="retry"
    >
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
          v-else
          label="Tick off a bucket list item"
          @add="choosing = true"
        />
      </template>
    </PhoneDaySection>

    <PickDialog
      v-if="choosing"
      title="What did you do?"
      :options="choices"
      add-label="Something new"
      @add="addDone"
      @pick="pick"
      @close="choosing = false"
    />
    <PhoneBucketDialog v-if="adding" @close="adding = false" />
    <PhoneBucketDialog
      v-if="addingDone"
      @created="pick"
      @close="addingDone = false"
    />
    <PhoneBucketDialog
      v-if="opened"
      :key="opened.id"
      :item="opened"
      @close="opened = null"
    />
  </div>
</template>
