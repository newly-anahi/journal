<script setup lang="ts">
import { AddRow, Alert, TextInput } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { BucketListCompletion, BucketListItem } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import BucketListItems from "./BucketListItems.vue";
import TagItems from "./TagItems.vue";

// Logging a visit backdates it to entryDate. An item stays after being logged,
// so "done" means done on entryDate.
const props = defineProps<{ entryDate: string }>();

const {
  items,
  tags,
  loaded,
  loadBucketList,
  createBucketListItem,
  updateBucketListItem,
  removeBucketListItem,
  logCompletion,
  unlogCompletion,
  createTag,
} = useBucketList();
const { error, attempt } = useAction();

const search = ref("");
const selectedTagIds = ref(new Set<string>());

onMounted(() => {
  if (!loaded.value) attempt(loadBucketList);
});

function matchesFilters(item: BucketListItem): boolean {
  const matchesSearch = item.text
    .toLowerCase()
    .includes(search.value.trim().toLowerCase());
  const matchesTags =
    selectedTagIds.value.size === 0 ||
    item.tag_ids.some((tagId) => selectedTagIds.value.has(tagId));
  return matchesSearch && matchesTags;
}

function completionToday(
  item: BucketListItem,
): BucketListCompletion | undefined {
  return item.completions.find((c) => c.done_date === props.entryDate);
}

const filtered = computed(() => items.value.filter(matchesFilters));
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

function addTagToItem(item: BucketListItem, tagId: string) {
  return attempt(() =>
    updateBucketListItem(item.id, { tag_ids: [...item.tag_ids, tagId] }),
  );
}

function removeTagFromItem(item: BucketListItem, tagId: string) {
  return attempt(() =>
    updateBucketListItem(item.id, {
      tag_ids: item.tag_ids.filter((id) => id !== tagId),
    }),
  );
}

function addItem(text: string) {
  return attempt(() => createBucketListItem(text, []));
}

function remove(id: string) {
  return attempt(() => removeBucketListItem(id));
}

function createNewTag(name: string) {
  return attempt(() => createTag(name));
}
</script>

<template>
  <section class="bucket-list-panel">
    <Alert v-if="error !== null">{{ error }}</Alert>

    <BucketListItems
      :items="done"
      :all-tags="tags"
      done
      @toggle="unlogToday"
      @remove="remove"
    />

    <TextInput
      v-model="search"
      placeholder="Search the list..."
      class="search"
    />

    <TagItems
      v-model="selectedTagIds"
      :tags="tags"
      @create-tag="createNewTag"
    />

    <BucketListItems
      :items="notDone"
      :all-tags="tags"
      :done="false"
      @toggle="logToday"
      @remove="remove"
      @add-tag="addTagToItem"
      @remove-tag="removeTagFromItem"
    />
    <AddRow class="new-item" placeholder="Add to the list..." :add="addItem" />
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
