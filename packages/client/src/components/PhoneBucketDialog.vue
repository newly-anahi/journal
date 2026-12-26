<script setup lang="ts">
import {
  Confirm,
  Field,
  FormDialog,
  Icon,
  IconButton,
  TextInput,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { ref } from "vue";

import type { BucketListItem, UpdateBucketListItemBody } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import { blankToNull } from "../composables/useTasks";
import { isGone } from "../errors";
import PhoneDetailsFields from "./PhoneDetailsFields.vue";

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

async function remove() {
  const removed = await attemptOnce(id, () => removeBucketListItem(id));
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="item ? 'Edit item' : 'New item'"
    :saving="saving"
    :can-save="text.trim() !== ''"
    :error="error"
    :focus-first="!item"
    @save="save"
    @close="emit('close')"
  >
    <Field label="Item">
      <TextInput v-model="text" />
    </Field>
    <PhoneDetailsFields
      v-model:description="description"
      v-model:location="location"
    />
    <template v-if="item" #delete>
      <Confirm
        title="Delete this item?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton variant="danger" aria-label="Delete" @click="remove">
          <Icon :icon="Trash2" :size="20" />
        </IconButton>
      </Confirm>
    </template>
  </FormDialog>
</template>
