<script setup lang="ts">
import { Alert, TextInput } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import { useBucketList } from "../composables/useBucketList";
import BucketListItems from "./BucketListItems.vue";
import TagItems from "./TagItems.vue";

// Always embedded in an entry's panel -- logging a visit backdates it to
// entryDate instead of today, same implicit-link rule as TasksPanel. Unlike
// Task, an item stays after being logged (recurring, not one-way), so
// "done" here means "done today," scoped to this entry -- other days'
// completions don't affect which section an item is in.
const props = defineProps<{ entryId: string; entryDate: string }>();

const {
  items,
  tags,
  loaded,
  load,
  createItem,
  updateItem,
  removeItem,
  logCompletion,
  unlogCompletion,
} = useBucketList();
const error = ref<string | null>(null);

const search = ref("");
const selectedTagIds = ref(new Set<string>());

onMounted(() => {
  if (!loaded.value) load().catch((e) => (error.value = String(e)));
});

function matchesFilters(item: (typeof items.value)[number]) {
  const matchesSearch = item.text
    .toLowerCase()
    .includes(search.value.trim().toLowerCase());
  const matchesTags =
    selectedTagIds.value.size === 0 ||
    item.tags.some((tag) => selectedTagIds.value.has(tag.id));
  return matchesSearch && matchesTags;
}

function completionToday(item: (typeof items.value)[number]) {
  return item.completions.find((c) => c.done_date === props.entryDate);
}

const filtered = computed(() => items.value.filter(matchesFilters));
const notDone = computed(() =>
  filtered.value.filter((item) => !completionToday(item)),
);
const done = computed(() =>
  filtered.value.filter((item) => completionToday(item)),
);

async function logToday(item: (typeof items.value)[number]) {
  try {
    await logCompletion(item.id, props.entryDate);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function unlogToday(item: (typeof items.value)[number]) {
  const completion = completionToday(item);
  if (!completion) return;
  try {
    await unlogCompletion(item.id, completion.id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function addTagToItem(item: (typeof items.value)[number], tagId: string) {
  try {
    await updateItem(item.id, {
      tag_ids: [...item.tags.map((t) => t.id), tagId],
    });
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function removeTagFromItem(
  item: (typeof items.value)[number],
  tagId: string,
) {
  try {
    await updateItem(item.id, {
      tag_ids: item.tags.filter((tag) => tag.id !== tagId).map((t) => t.id),
    });
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function addItem(text: string) {
  try {
    await createItem(text, []);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function remove(id: string) {
  try {
    await removeItem(id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <section class="bucket-list-panel">
    <Alert v-if="error">{{ error }}</Alert>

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
      @error="(message) => (error = message)"
    />

    <BucketListItems
      :items="notDone"
      :all-tags="tags"
      :done="false"
      @toggle="logToday"
      @remove="remove"
      @add-tag="addTagToItem"
      @remove-tag="removeTagFromItem"
      @add-item="addItem"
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
  gap: 0.6rem;
}
</style>
