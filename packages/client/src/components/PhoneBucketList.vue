<script setup lang="ts">
import { AddRow, Alert, Button } from "@journal/ui-common";
import { computed, onMounted, ref, shallowReactive } from "vue";

import type { BucketListCompletion, BucketListItem as Item } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import { useToday } from "../composables/useToday";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneSection from "./PhoneSection.vue";
import PhoneTagsDialog from "./PhoneTagsDialog.vue";

// Needs no entry: a completion links to a day by its done_date. An item stays
// on the list after being done, so "done" means done today.
const today = useToday();

const {
  items,
  tags,
  loaded,
  loadBucketList,
  createBucketListItem,
  removeBucketListItem,
  logCompletion,
  unlogCompletion,
} = useBucketList();
const { error, attempt, attemptOnce } = useAction();

onMounted(() => {
  if (!loaded.value) attempt(loadBucketList);
});

function completionThisDay(item: Item): BucketListCompletion | undefined {
  return item.completions.find((c) => c.done_date === today.value);
}

function previousCount(item: Item): number {
  return item.completions.filter((c) => c.done_date !== today.value).length;
}

const open = computed(() =>
  items.value.filter((item) => completionThisDay(item) === undefined),
);
const doneThisDay = computed(() =>
  items.value.filter((item) => completionThisDay(item) !== undefined),
);

function tagNames(item: Item): string[] {
  const tagged = tags.value.filter((tag) => item.tag_ids.includes(tag.id));
  return tagged.map((tag) => tag.name);
}

// The item whose tags dialog is up.
const openedId = ref<string | null>(null);
const opened = computed(() =>
  items.value.find((item) => item.id === openedId.value),
);

// The items whose tick is on its way.
const saving = shallowReactive(new Set<string>());

// A second tap while the first is saving would log the day twice.
async function toggle(item: Item) {
  if (saving.has(item.id)) return;

  const completion = completionThisDay(item);
  const date = today.value;
  saving.add(item.id);
  await attempt(() =>
    completion === undefined
      ? logCompletion(item.id, date)
      : unlogCompletion(item.id, completion.id),
  );
  saving.delete(item.id);
}

function addItem(text: string) {
  return attempt(() => createBucketListItem(text, []));
}

function remove(item: Item) {
  return attemptOnce(item.id, () => removeBucketListItem(item.id));
}
</script>

<template>
  <div class="phone-bucket-list">
    <Alert v-if="error !== null">{{ error }}</Alert>
    <Button v-if="!loaded && error !== null" @click="attempt(loadBucketList)">
      Try again
    </Button>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <AddRow placeholder="Add to the list..." :add="addItem" />

      <p v-if="open.length === 0" class="note">Nothing left on the list.</p>
      <div v-else class="card">
        <PhoneBucketRow
          v-for="item in open"
          :key="item.id"
          :item="item"
          :done="false"
          :previous-count="previousCount(item)"
          :saving="saving.has(item.id)"
          :tag-names="tagNames(item)"
          @toggle="toggle(item)"
          @remove="remove(item)"
          @open="openedId = item.id"
        />
      </div>

      <PhoneSection v-if="doneThisDay.length > 0" title="Done today">
        <PhoneBucketRow
          v-for="item in doneThisDay"
          :key="item.id"
          :item="item"
          done
          :previous-count="previousCount(item)"
          :saving="saving.has(item.id)"
          :tag-names="tagNames(item)"
          @toggle="toggle(item)"
          @remove="remove(item)"
          @open="openedId = item.id"
        />
      </PhoneSection>

      <PhoneTagsDialog
        v-if="opened"
        :key="opened.id"
        :item="opened"
        @close="openedId = null"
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
