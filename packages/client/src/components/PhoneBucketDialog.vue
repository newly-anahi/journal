<script setup lang="ts">
import {
  Confirm,
  FormDialog,
  Icon,
  IconButton,
  TextInput,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { onMounted, ref, useTemplateRef } from "vue";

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

// A new item starts in its box.
const textField = useTemplateRef("textField");
onMounted(() => {
  if (!props.item) textField.value?.querySelector("input")?.focus();
});
</script>

<template>
  <FormDialog
    :title="item ? 'Edit item' : 'New item'"
    :saving="saving"
    :can-save="text.trim() !== ''"
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="phone-bucket-dialog">
      <div ref="textField">
        <TextInput v-model="text" placeholder="Item" aria-label="Item" />
      </div>
      <PhoneDetailsFields
        v-model:description="description"
        v-model:location="location"
      />
    </div>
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

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-bucket-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

  .text-input {
    width: 100%;
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
</style>
