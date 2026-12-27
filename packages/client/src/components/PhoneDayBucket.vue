<script setup lang="ts">
import { computed, ref } from "vue";

import type { BucketListItem } from "../api";
import { dayBucketItems } from "../bucketDay";
import { bucketTicks, useBucketList } from "../composables/useBucketList";
import { useKeptRows } from "../composables/useKeptRows";
import { useSectionLoad } from "../composables/useSectionLoad";
import { sortBucketItems } from "../sort";
import PhoneBucketDialog from "./PhoneBucketDialog.vue";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneDaySection from "./PhoneDaySection.vue";

// What a day did off the bucket list, there only with a row or a failure.
// A row unticked here stays, so it can be undone.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { items, loaded, loadBucketList } = useBucketList();
const { failure, retry } = useSectionLoad(loaded, loadBucketList, () =>
  emit("settled"),
);

const isToday = computed(() => props.date === props.today);
const sorted = computed(() => sortBucketItems(items.value, props.date));

// One just ticked shows before the server answers.
const isTicking = (id: string) =>
  bucketTicks.get(`${id}/${props.date}`) === true;
const rows = useKeptRows(
  true,
  (kept) => dayBucketItems(sorted.value, props.date, isTicking, kept),
  (item) => item.id,
);
// The item as opened: one deleted meanwhile keeps its dialog.
const opened = ref<BucketListItem | null>(null);
</script>

<template>
  <div class="phone-day-bucket">
    <!-- Not before `ready`: a heading would show, then go. -->
    <PhoneDaySection
      v-if="ready && (rows.length > 0 || failure !== null)"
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
    </PhoneDaySection>

    <PhoneBucketDialog
      v-if="opened"
      :key="opened.id"
      :item="opened"
      @close="opened = null"
    />
  </div>
</template>
