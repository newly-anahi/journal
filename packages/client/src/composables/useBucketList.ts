import { ref } from "vue";

import { api, type BucketListItem, type Tag } from "../api";

// Module-level singleton (same pattern as useEntries/useTasks) -- the
// entry-embedded Bucket list tab is the only consumer today, but a shared
// ref keeps room for a second one without duplicate fetches.
const items = ref<BucketListItem[]>([]);
const tags = ref<Tag[]>([]);
const loaded = ref(false);

async function load() {
  [items.value, tags.value] = await Promise.all([
    api.bucketList.list(),
    api.tag.list(),
  ]);
  loaded.value = true;
}

async function createItem(text: string, tagIds: string[]) {
  const created = await api.bucketList.create({
    text,
    tag_ids: tagIds.length ? tagIds : undefined,
  });
  items.value.push(created);
}

async function updateItem(
  id: string,
  body: Parameters<typeof api.bucketList.update>[1],
) {
  const updated = await api.bucketList.update(id, body);
  const index = items.value.findIndex((item) => item.id === id);
  if (index !== -1) items.value[index] = updated;
}

async function removeItem(id: string) {
  await api.bucketList.remove(id);
  items.value = items.value.filter((item) => item.id !== id);
}

async function logCompletion(itemId: string, entryDate: string) {
  const completion = await api.bucketList.addCompletion(itemId, {
    entry_date: entryDate,
  });
  const item = items.value.find((i) => i.id === itemId);
  if (item) item.completions.unshift(completion);
}

// "Unlog" -- removes one specific completion (e.g. one logged by mistake),
// not the whole item. The item stays, re-doable, same as before it was ever
// completed.
async function unlogCompletion(itemId: string, completionId: string) {
  await api.bucketList.removeCompletion(completionId);
  const item = items.value.find((i) => i.id === itemId);
  if (item) {
    item.completions = item.completions.filter((c) => c.id !== completionId);
  }
}

// The server can't enforce unique names over ciphertext, so the loaded
// (decrypted) list is checked here. Two devices creating the same new tag at
// once can still both win; the duplicate is harmless.
async function createTag(name: string) {
  const existing = tags.value.find((tag) => tag.name === name);
  if (existing) return existing;

  const tag = await api.tag.create({ name });
  tags.value.push(tag);
  tags.value.sort((a, b) => a.name.localeCompare(b.name));
  return tag;
}

export function useBucketList() {
  return {
    items,
    tags,
    loaded,
    load,
    createItem,
    updateItem,
    removeItem,
    logCompletion,
    unlogCompletion,
    createTag,
  };
}
