import { ref } from "vue";

import {
  api,
  type BucketListItem,
  type Tag,
  type UpdateBucketListItemBody,
} from "../api";
import { createKeyedQueue } from "../keyedQueue";
import { createReload } from "../reload";
import { sortByName } from "../sort";

// Module-level singleton: one shared list, no duplicate fetches.
const items = ref<BucketListItem[]>([]);
const tags = ref<Tag[]>([]);
const loaded = ref(false);

// Tag creations still in flight, by name: a second request for the same name
// joins the first instead of creating a duplicate.
const creatingTags = new Map<string, Promise<Tag>>();

// An item's tag writes each replace its whole set, so they take turns.
const tagWrites = createKeyedQueue();

async function loadBucketList() {
  [items.value, tags.value] = await Promise.all([
    api.bucketList.list(),
    api.tag.list(),
  ]);
  loaded.value = true;
}

const refreshItems = createReload(items, () => api.bucketList.list());
const refreshTags = createReload(tags, () => api.tag.list());

async function reloadBucketList() {
  if (loaded.value) await Promise.all([refreshItems(), refreshTags()]);
}

async function createBucketListItem(text: string, tagIds: string[]) {
  const created = await api.bucketList.create({ text, tag_ids: tagIds });
  // A reload may have brought it first.
  if (!items.value.some((item) => item.id === created.id)) {
    items.value.push(created);
  }
}

async function updateBucketListItem(
  id: string,
  body: UpdateBucketListItemBody,
) {
  const updated = await api.bucketList.update(id, body);
  const index = items.value.findIndex((item) => item.id === id);
  if (index !== -1) items.value[index] = updated;
}

function setBucketListItemTag(id: string, tagId: string, tagged: boolean) {
  return tagWrites(id, async () => {
    // Read now, so it holds the writes queued before this one.
    const item = items.value.find((i) => i.id === id);
    if (!item) return;

    const others = item.tag_ids.filter((t) => t !== tagId);
    await updateBucketListItem(id, {
      tag_ids: tagged ? [...others, tagId] : others,
    });
  });
}

async function removeBucketListItem(id: string) {
  await api.bucketList.remove(id);
  items.value = items.value.filter((item) => item.id !== id);
}

async function logCompletion(itemId: string, entryDate: string) {
  const completion = await api.bucketList.addCompletion(itemId, {
    done_date: entryDate,
  });
  const item = items.value.find((i) => i.id === itemId);
  // A reload may have brought it first.
  if (item && !item.completions.some((c) => c.id === completion.id)) {
    item.completions.unshift(completion);
  }
}

// Removes one completion, not the item.
async function unlogCompletion(itemId: string, completionId: string) {
  await api.bucketList.removeCompletion(completionId);
  const item = items.value.find((i) => i.id === itemId);
  if (item) {
    item.completions = item.completions.filter((c) => c.id !== completionId);
  }
}

async function createNewTag(name: string): Promise<Tag> {
  const tag = await api.tag.create({ name });
  // A reload may have brought it first.
  if (!tags.value.some((t) => t.id === tag.id)) {
    tags.value = sortByName([...tags.value, tag]);
  }
  return tag;
}

// The server can't enforce unique names over ciphertext, so the loaded
// (decrypted) list is checked here. Two devices creating the same new tag at
// once can still both win; the duplicate is harmless.
async function createTag(name: string): Promise<Tag> {
  const existing = tags.value.find((tag) => tag.name === name);
  if (existing) return existing;

  const creating = creatingTags.get(name);
  if (creating) return creating;

  const created = createNewTag(name).finally(() => creatingTags.delete(name));
  creatingTags.set(name, created);
  return created;
}

export function useBucketList() {
  return {
    items,
    tags,
    loaded,
    loadBucketList,
    reloadBucketList,
    createBucketListItem,
    updateBucketListItem,
    setBucketListItemTag,
    removeBucketListItem,
    logCompletion,
    unlogCompletion,
    createTag,
  };
}
