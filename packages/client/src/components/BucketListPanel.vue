<script setup lang="ts">
import { AddInput, Alert, TextInput } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { BucketListCompletion, BucketListItem } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import BucketListItems from "./BucketListItems.vue";

// Logging a visit backdates it to entryDate. An item stays after being logged,
// so "done" means done on entryDate.
const props = defineProps<{ entryDate: string }>();

const {
  items,
  loaded,
  loadBucketList,
  createBucketListItem,
  removeBucketListItem,
  logCompletion,
  unlogCompletion,
} = useBucketList();
const { error, attempt } = useAction();

const search = ref("");

onMounted(() => {
  if (!loaded.value) attempt(loadBucketList);
});

function matchesSearch(item: BucketListItem): boolean {
  return item.text.toLowerCase().includes(search.value.trim().toLowerCase());
}

function completionToday(
  item: BucketListItem,
): BucketListCompletion | undefined {
  return item.completions.find((c) => c.done_date === props.entryDate);
}

const filtered = computed(() => items.value.filter(matchesSearch));
const notDone = computed(() =>
  filtered.value.filter((item) => completionToday(item) === undefined),
);
const done = computed(() =>
  filtered.value.filter((item) => completionToday(item) !== undefined),
);

function logToday(item: BucketListItem) {
  return attempt(() => logCompletion(item.id, props.entryDate));
}

function unlogToday(item: BucketListItem) {
  const completion = completionToday(item);
  if (completion === undefined) return;

  return attempt(() => unlogCompletion(item.id, completion.id));
}

function addItem(text: string) {
  return attempt(() => createBucketListItem({ text }));
}

function remove(id: string) {
  return attempt(() => removeBucketListItem(id));
}
</script>

<template>
  <section class="bucket-list-panel">
    <Alert v-if="error !== null">{{ error }}</Alert>

    <BucketListItems :items="done" done @toggle="unlogToday" @remove="remove" />

    <TextInput
      v-model="search"
      placeholder="Search the list..."
      class="search"
    />

    <BucketListItems
      :items="notDone"
      :done="false"
      @toggle="logToday"
      @remove="remove"
    />
    <AddInput
      class="new-item"
      placeholder="Add to the list..."
      :add="addItem"
    />
  </section>
</template>

<style scoped lang="scss">
.bucket-list-panel {
  height: 100%;
  overflow-y: auto;
  padding: 1.5rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.new-item {
  margin-top: 0.5rem;
}
</style>
