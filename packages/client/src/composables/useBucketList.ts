import { ref, shallowReactive } from "vue";

import {
  api,
  type BucketListItem,
  type CreateBucketListItemBody,
  type UpdateBucketListItemBody,
} from "../api";
import { createDrafts, trackUnsaved } from "../drafts";
import { isGone } from "../errors";
import { createReload } from "../reload";

// Module-level singleton: one shared list, no duplicate fetches.
const items = ref<BucketListItem[]>([]);
const loaded = ref(false);

async function loadBucketList() {
  items.value = await api.bucketList.list();
  loaded.value = true;
}

const refreshItems = createReload(items, () => api.bucketList.list());

async function reloadBucketList() {
  if (loaded.value) await refreshItems();
  else await loadBucketList();
}

async function createBucketListItem(body: CreateBucketListItemBody) {
  const created = await api.bucketList.create(body);

  // A reload, or an earlier send, may have listed it.
  const index = items.value.findIndex((item) => item.id === created.id);
  if (index === -1) items.value.push(created);
  else items.value[index] = created;
}

async function updateBucketListItem(
  id: string,
  body: UpdateBucketListItemBody,
) {
  const updated = await api.bucketList.update(id, body);
  const index = items.value.findIndex((item) => item.id === id);
  if (index !== -1) items.value[index] = updated;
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

export function useBucketList() {
  return {
    items,
    loaded,
    loadBucketList,
    reloadBucketList,
    createBucketListItem,
    updateBucketListItem,
    removeBucketListItem,
    retryRemove,
    isDeleteFailed,
    logCompletion,
    unlogCompletion,
  };
}
