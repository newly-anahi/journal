<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { BucketListItem as Item } from "../api";
import { isDoneOn } from "../bucketDay";
import { useBucketList } from "../composables/useBucketList";
import { useLoad } from "../composables/useLoad";
import { useToday } from "../composables/useToday";
import { sortBucketItems } from "../sort";
import PhoneBucketDialog from "./PhoneBucketDialog.vue";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneEmptyNote from "./PhoneEmptyNote.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// Needs no entry: a completion links to a day by its done_date. An item stays
// on the list after being done, so "done" means done today.
const today = useToday();

const { items, loaded, loadBucketList } = useBucketList();
const { error: loadError, load } = useLoad();

onMounted(() => {
  if (!loaded.value) load(loadBucketList);
});

const sorted = computed(() => sortBucketItems(items.value));
const open = computed(() =>
  sorted.value.filter((item) => !isDoneOn(item, today.value)),
);
const doneThisDay = computed(() =>
  sorted.value.filter((item) => isDoneOn(item, today.value)),
);

// Whether the dialog for a new item is open.
const adding = ref(false);
// The item as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Item | null>(null);
</script>

<template>
  <div class="phone-bucket-list">
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`The bucket list didn't load: ${loadError}`"
      :retry="() => load(loadBucketList)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <template v-else>
      <Section>
        <AddRow label="Add an item" @add="adding = true" />
        <PhoneBucketRow
          v-for="item in open"
          :key="item.id"
          :item="item"
          :date="today"
          @open="opened = item"
        />
      </Section>
      <PhoneEmptyNote v-if="sorted.length === 0">
        Nothing left on the list
      </PhoneEmptyNote>
      <p v-else-if="open.length === 0" class="note">Nothing left on the list</p>

      <Section v-if="doneThisDay.length > 0" title="Done today">
        <PhoneBucketRow
          v-for="item in doneThisDay"
          :key="item.id"
          :item="item"
          :date="today"
          @open="opened = item"
        />
      </Section>

      <PhoneBucketDialog v-if="adding" @close="adding = false" />
      <PhoneBucketDialog
        v-if="opened"
        :key="opened.id"
        :item="opened"
        @close="opened = null"
      />
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-bucket-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.note {
  @include p.note;
  margin: 0;
  padding: 0.75rem 0.25rem 0;
}
</style>
