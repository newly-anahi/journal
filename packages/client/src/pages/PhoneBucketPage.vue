<script setup lang="ts">
import { AddRow, Alert, Button } from "@journal/ui-common";
import { computed, onMounted } from "vue";

import type { BucketListCompletion, BucketListItem as Item } from "../api";
import BucketListItem from "../components/BucketListItem.vue";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import { useDateParam } from "../composables/useDateParam";

// Needs no entry: a completion links to a day by its done_date. An item stays
// on the list after being done, so "done" means done on this day. Tags are
// laptop-only: no chips, no filter.
const {
  items,
  loaded,
  loadBucketList,
  createBucketListItem,
  removeBucketListItem,
  logCompletion,
  unlogCompletion,
} = useBucketList();
const { error, attempt, attemptOnce } = useAction();
const date = useDateParam();

onMounted(() => {
  if (!loaded.value) attempt(loadBucketList);
});

function completionThisDay(item: Item): BucketListCompletion | undefined {
  return item.completions.find((c) => c.done_date === date.value);
}

function previousCount(item: Item): number {
  return item.completions.filter((c) => c.done_date !== date.value).length;
}

const open = computed(() =>
  items.value.filter((item) => completionThisDay(item) === undefined),
);
const doneThisDay = computed(() =>
  items.value.filter((item) => completionThisDay(item) !== undefined),
);

// A second tap while the first is saving would log the day twice.
function logThisDay(item: Item) {
  return attemptOnce(item.id, () => logCompletion(item.id, date.value));
}

function unlogThisDay(item: Item) {
  const completion = completionThisDay(item);
  if (completion === undefined) return;

  return attemptOnce(item.id, () => unlogCompletion(item.id, completion.id));
}

function addItem(text: string) {
  return attempt(() => createBucketListItem(text, []));
}

function remove(item: Item) {
  return attemptOnce(item.id, () => removeBucketListItem(item.id));
}
</script>

<template>
  <div class="phone-bucket">
    <Alert v-if="error !== null">{{ error }}</Alert>
    <Button v-if="!loaded && error !== null" @click="attempt(loadBucketList)">
      Try again
    </Button>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <AddRow placeholder="Add to the list..." @add="addItem" />

      <section class="item-list">
        <p v-if="open.length === 0" class="note">Nothing left on the list.</p>
        <BucketListItem
          v-for="item in open"
          :key="item.id"
          :item="item"
          :all-tags="[]"
          :done="false"
          :previous-count="previousCount(item)"
          @toggle="logThisDay(item)"
          @remove="remove(item)"
        />
      </section>

      <section v-if="doneThisDay.length > 0" class="item-list">
        <h2 class="section-label">Done this day</h2>
        <BucketListItem
          v-for="item in doneThisDay"
          :key="item.id"
          :item="item"
          :all-tags="[]"
          done
          :previous-count="previousCount(item)"
          @toggle="unlogThisDay(item)"
          @remove="remove(item)"
        />
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss">
.phone-bucket {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  font-family: var(--font-sans);
}
.item-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.section-label {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
