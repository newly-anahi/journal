import { reactive, ref, shallowReactive } from "vue";

import {
  api,
  type BucketListItem,
  type Tag,
  type UpdateBucketListItemBody,
} from "../api";
import { createDrafts, trackBoxes, trackUnsaved } from "../drafts";
import { isGone } from "../errors";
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
  else await loadBucketList();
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

// The tag taps on their way, and those that failed: `itemId/tagId` to whether
// tagged. Module-level: a tap outlives its dialog.
const pendingTags = shallowReactive(new Map<string, { tagged: boolean }>());
const failedTags = shallowReactive(new Map<string, boolean>());

/** Whether the item has the tag, counting a tap still on its way. */
function isTagged(item: BucketListItem, tagId: string): boolean {
  const pending = pendingTags.get(`${item.id}/${tagId}`);
  return pending?.tagged ?? item.tag_ids.includes(tagId);
}

async function tapTag(itemId: string, tagId: string, tagged: boolean) {
  const key = `${itemId}/${tagId}`;
  const tap = { tagged };
  pendingTags.set(key, tap);
  failedTags.delete(key);

  let saved = true;
  try {
    await setBucketListItemTag(itemId, tagId, tagged);
  } catch {
    saved = false;
  }

  // A later tap on this tag decides what shows.
  if (pendingTags.get(key) !== tap) return;

  pendingTags.delete(key);
  if (!saved) failedTags.set(key, tagged);
}

trackUnsaved({
  kind: "changes",
  hasUnsaved: () => pendingTags.size > 0 || failedTags.size > 0,
  hasFailed: () => failedTags.size > 0,
  retry: () => {
    for (const [key, tagged] of [...failedTags]) {
      const [itemId, tagId] = key.split("/") as [string, string];
      tapTag(itemId, tagId, tagged);
    }
  },
});

function hasFailedTags(itemId: string): boolean {
  return [...failedTags.keys()].some((key) => key.startsWith(`${itemId}/`));
}

function retryTags(itemId: string) {
  for (const [key, tagged] of [...failedTags]) {
    const [item, tagId] = key.split("/");
    if (item === itemId) tapTag(itemId, tagId!, tagged);
  }
}

// The deletes that failed, by item id. Only a tap sends one again.
const failedDeletes = shallowReactive(new Set<string>());
const isDeleteFailed = (id: string) => failedDeletes.has(id);

async function removeBucketListItem(id: string) {
  failedDeletes.delete(id);
  try {
    await api.bucketList.remove(id);
  } catch (e) {
    failedDeletes.add(id);
    throw e;
  }
  const ticks = bucketTicks.keys().filter((key) => key.startsWith(`${id}/`));
  ticks.forEach(bucketTicks.discard);
  items.value = items.value.filter((item) => item.id !== id);
}

// Its row, or the strip, says so: nothing more to do with a failure here.
const retryRemove = (id: string) => removeBucketListItem(id).catch(() => {});

trackUnsaved({
  kind: "changes",
  hasUnsaved: () => failedDeletes.size > 0,
  hasFailed: () => failedDeletes.size > 0,
  retry: () => [...failedDeletes].forEach(retryRemove),
});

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

// Every completion of the item on that day.
async function unlogDay(itemId: string, date: string) {
  const item = items.value.find((i) => i.id === itemId);
  const logged = item?.completions.filter((c) => c.done_date === date) ?? [];
  for (const completion of logged) {
    await unlogCompletion(itemId, completion.id);
  }
}

/** Each tick until the server has it, by `itemId/date`. */
export const bucketTicks = createDrafts<boolean>(async (key, done) => {
  const [id, date] = key.split("/") as [string, string];
  try {
    await (done ? logCompletion(id, date) : unlogDay(id, date));
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the tick is dropped.
    await refreshItems();
  }
}, "changes");

async function createNewTag(name: string): Promise<Tag> {
  const tag = await api.tag.create({ name });
  // A reload may have brought it first.
  if (!tags.value.some((t) => t.id === tag.id)) {
    tags.value = sortByName([...tags.value, tag]);
  }
  return tag;
}

/** Deletes the tag, which takes it off every item. */
async function removeTag(id: string) {
  await api.tag.remove(id);

  tags.value = tags.value.filter((tag) => tag.id !== id);
  for (const item of items.value) {
    item.tag_ids = item.tag_ids.filter((tagId) => tagId !== id);
  }
  for (const key of failedTags.keys()) {
    if (key.endsWith(`/${id}`)) failedTags.delete(key);
  }
}

/** The new tag's name box. Module-level: its text outlives the dialog. */
const newTag = reactive({ text: "", saving: false, failed: false });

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

// Resolves to whether the box's tag was added.
async function addNewTag(): Promise<boolean> {
  const sent = newTag.text.trim();
  if (sent === "" || newTag.saving) return false;

  newTag.saving = true;
  newTag.failed = false;
  try {
    await createTag(sent);
    // More may have been typed meanwhile.
    if (newTag.text.trim() === sent) newTag.text = "";
    return true;
  } catch {
    newTag.failed = true;
    return false;
  } finally {
    newTag.saving = false;
  }
}

/** The new item's box. Module-level: its text outlives the list. */
const newItem = reactive({ text: "", saving: false, failed: false });

async function addNewItem() {
  const sent = newItem.text.trim();
  if (sent === "" || newItem.saving) return;

  newItem.saving = true;
  newItem.failed = false;
  try {
    await createBucketListItem(sent, []);
    // More may have been typed meanwhile.
    if (newItem.text.trim() === sent) newItem.text = "";
  } catch {
    newItem.failed = true;
  }
  newItem.saving = false;
}

trackBoxes(() => [
  { box: newItem, send: addNewItem },
  { box: newTag, send: addNewTag },
]);

export function useBucketList() {
  return {
    items,
    tags,
    loaded,
    loadBucketList,
    reloadBucketList,
    createBucketListItem,
    updateBucketListItem,
    isTagged,
    tapTag,
    hasFailedTags,
    retryTags,
    newTag,
    addNewTag,
    newItem,
    addNewItem,
    removeTag,
    removeBucketListItem,
    retryRemove,
    isDeleteFailed,
    logCompletion,
    unlogCompletion,
    createTag,
  };
}
