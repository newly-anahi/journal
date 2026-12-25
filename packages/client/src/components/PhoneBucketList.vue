<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import type { BucketListCompletion, BucketListItem as Item } from "../api";
import { bucketTicks, useBucketList } from "../composables/useBucketList";
import { useLoad } from "../composables/useLoad";
import { useToday } from "../composables/useToday";
import { sortBucketItems } from "../sort";
import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneBucketDialog from "./PhoneBucketDialog.vue";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneSection from "./PhoneSection.vue";

// Needs no entry: a completion links to a day by its done_date. An item stays
// on the list after being done, so "done" means done today.
const today = useToday();

const { items, loaded, loadBucketList, retryRemove, isDeleteFailed } =
  useBucketList();
const { error: loadError, load } = useLoad();

onMounted(() => {
  if (!loaded.value) load(loadBucketList);
});

function completionThisDay(item: Item): BucketListCompletion | undefined {
  return item.completions.find((c) => c.done_date === today.value);
}

function previousCount(item: Item): number {
  return item.completions.filter((c) => c.done_date !== today.value).length;
}

const sorted = computed(() => sortBucketItems(items.value));
const open = computed(() =>
  sorted.value.filter((item) => completionThisDay(item) === undefined),
);
const doneThisDay = computed(() =>
  sorted.value.filter((item) => completionThisDay(item) !== undefined),
);

// Whether the dialog for a new item is open.
const adding = ref(false);
// The item as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Item | null>(null);

// The tick of today that hasn't reached the server.
const tickKey = (item: Item) => `${item.id}/${today.value}`;
const isTickFailed = (item: Item) =>
  bucketTicks.errorOf(tickKey(item)) !== null;
const isSaving = (item: Item) =>
  bucketTicks.get(tickKey(item)) !== undefined && !isTickFailed(item);

function toggle(item: Item) {
  const key = tickKey(item);
  bucketTicks.schedule(key, completionThisDay(item) === undefined);
  return bucketTicks.flush(key);
}
</script>

<template>
  <div class="phone-bucket-list">
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`The list didn't load: ${loadError}`"
      :retry="() => load(loadBucketList)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <template v-else>
      <div class="card">
        <PhoneAddRow label="Add an item" @add="adding = true" />
        <PhoneBucketRow
          v-for="item in open"
          :key="item.id"
          :item="item"
          :done="false"
          :previous-count="previousCount(item)"
          :saving="isSaving(item)"
          :tick-failed="isTickFailed(item)"
          :delete-failed="isDeleteFailed(item.id)"
          @toggle="toggle(item)"
          @retry-tick="bucketTicks.flush(tickKey(item))"
          @remove="retryRemove(item.id)"
          @open="opened = item"
        />
      </div>
      <p v-if="open.length === 0" class="note">Nothing left on the list.</p>

      <PhoneSection v-if="doneThisDay.length > 0" title="Done today">
        <PhoneBucketRow
          v-for="item in doneThisDay"
          :key="item.id"
          :item="item"
          done
          :previous-count="previousCount(item)"
          :saving="isSaving(item)"
          :tick-failed="isTickFailed(item)"
          :delete-failed="isDeleteFailed(item.id)"
          @toggle="toggle(item)"
          @retry-tick="bucketTicks.flush(tickKey(item))"
          @remove="retryRemove(item.id)"
          @open="opened = item"
        />
      </PhoneSection>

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
.card {
  @include p.card;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.note {
  @include p.note;
  margin: 0;
}
</style>
