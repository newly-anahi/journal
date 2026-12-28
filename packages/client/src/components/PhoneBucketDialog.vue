<script setup lang="ts">
import {
  FormDialog,
  FormRows,
  GrowingText,
  TextInput,
} from "@journal/ui-common";
import { computed, ref } from "vue";

import type { BucketListItem, UpdateBucketListItemBody } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import { blankToNull } from "../composables/useTasks";
import { isGone } from "../errors";
import { descriptionRow, locationRow } from "../formRowSpecs";
import MapLink from "./MapLink.vue";

// A bucket list item to edit, or none for a new one. Mounted only while open.
const props = defineProps<{ item?: BucketListItem }>();

const emit = defineEmits<{ close: [] }>();

const { createBucketListItem, updateBucketListItem, removeBucketListItem } =
  useBucketList();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same item.
const id = props.item?.id ?? crypto.randomUUID();
const text = ref(props.item?.text ?? "");
const description = ref(props.item?.description ?? "");
const location = ref(props.item?.location ?? "");

function fields() {
  return {
    text: text.value.trim(),
    description: blankToNull(description.value),
    location: blankToNull(location.value),
  };
}

const initial = fields();
const isChanged = computed(
  () => JSON.stringify(fields()) !== JSON.stringify(initial),
);

const rows = computed(() => [
  locationRow(location.value),
  descriptionRow(description.value),
]);

function onRemove(key: string) {
  if (key === "location") location.value = "";
  if (key === "description") description.value = "";
}

function changes(): UpdateBucketListItemBody {
  const now = fields();
  const changed: UpdateBucketListItemBody = {};

  if (now.text !== initial.text) changed.text = now.text;
  if (now.description !== initial.description) {
    changed.description = now.description;
  }
  if (now.location !== initial.location) changed.location = now.location;

  return changed;
}

async function create() {
  await createBucketListItem({ id, ...fields() });
}

async function edit() {
  const changed = changes();
  if (Object.keys(changed).length === 0) return;

  try {
    await updateBucketListItem(id, changed);
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This item was deleted.", { cause: e });
  }
}

const saving = ref(false);

async function save() {
  saving.value = true;
  const saved = await attemptOnce(id, props.item ? edit : create);
  saving.value = false;
  if (saved) emit("close");
}

const deleting = ref(false);

async function remove() {
  deleting.value = true;
  const removed = await attemptOnce(id, () => removeBucketListItem(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="item ? 'Edit item' : 'New item'"
    :saving="saving"
    :can-save="text.trim() !== ''"
    :changed="isChanged"
    :error="error"
    :focus-first="!item"
    :deletes="item && { title: 'Delete this item?' }"
    :deleting="deleting"
    @delete="remove"
    @save="save"
    @close="emit('close')"
  >
    <TextInput
      v-model="text"
      placeholder="Something to do one day"
      aria-label="Item"
    />
    <FormRows :cards="[rows]" @remove="onRemove">
      <template #location>
        <TextInput
          v-model="location"
          placeholder="Address, place or maps link"
          aria-label="Location"
        />
      </template>
      <template #location-under>
        <MapLink v-if="location.trim() !== ''" :location="location" />
      </template>
      <template #description>
        <GrowingText v-model="description" aria-label="Description" />
      </template>
    </FormRows>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// Under the row's value, past its icon.
.map-link {
  min-height: r.$touch-target;
  margin-left: 2rem;
}
</style>
