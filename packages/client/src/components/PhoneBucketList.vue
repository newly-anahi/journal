<script setup lang="ts">
import { Alert, Button, Icon, TextInput } from "@journal/ui-common";
import { Plus } from "lucide-vue-next";
import { computed, onMounted, ref, shallowReactive } from "vue";

import type { BucketListCompletion, BucketListItem as Item } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import { useToday } from "../composables/useToday";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneEditTagsDialog from "./PhoneEditTagsDialog.vue";
import PhoneNewTagDialog from "./PhoneNewTagDialog.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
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
  removeBucketListItem,
  logCompletion,
  unlogCompletion,
  isTagged,
  hasFailedTags,
  retryTags,
  newTag,
  addNewTag,
  newItem,
  addNewItem,
} = useBucketList();
const { error, attempt, attemptOnce } = useAction();

// Apart from `error`: a later load that works leaves nothing to say.
const { error: loadError, attempt: attemptLoad } = useAction();

onMounted(() => {
  if (!loaded.value) attemptLoad(loadBucketList);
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
  const tagged = tags.value.filter((tag) => isTagged(item, tag.id));
  return tagged.map((tag) => tag.name);
}

// The tag dialog that's up.
const tagDialog = ref<"add" | "edit" | null>(null);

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

function remove(item: Item) {
  return attemptOnce(item.id, () => removeBucketListItem(item.id));
}
</script>

<template>
  <div class="phone-bucket-list">
    <Alert v-if="error !== null">{{ error }}</Alert>
    <Alert v-if="!loaded && loadError !== null">{{ loadError }}</Alert>
    <Button
      v-if="!loaded && loadError !== null"
      @click="attemptLoad(loadBucketList)"
    >
      Try again
    </Button>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <div class="new-item">
        <TextInput
          v-model="newItem.text"
          placeholder="Add to the list..."
          @keyup.enter="addNewItem"
        />
        <Button :disabled="newItem.saving" @click="addNewItem">
          <Icon :icon="Plus" :size="14" />
          Add
        </Button>
      </div>
      <PhoneNotSaved
        v-if="newItem.failed && newItem.text.trim() !== ''"
        @retry="addNewItem"
      />

      <div class="tag-actions">
        <button type="button" class="link" @click="tagDialog = 'add'">
          Add a tag
        </button>
        <button type="button" class="link" @click="tagDialog = 'edit'">
          Edit tags
        </button>
      </div>
      <PhoneNotSaved v-if="newTag.failed" @retry="addNewTag" />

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
          :failed="hasFailedTags(item.id)"
          @retry="retryTags(item.id)"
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
          :failed="hasFailedTags(item.id)"
          @retry="retryTags(item.id)"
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
      <PhoneNewTagDialog v-if="tagDialog === 'add'" @close="tagDialog = null" />
      <PhoneEditTagsDialog
        v-if="tagDialog === 'edit'"
        @close="tagDialog = null"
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
.new-item {
  display: flex;
  gap: 0.5rem;

  .text-input {
    flex: 1;
    min-width: 0;
  }
}
.card {
  @include p.card;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.tag-actions {
  display: flex;
  gap: 1rem;
}
.link {
  @include p.link;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
