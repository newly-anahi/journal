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

import type { BucketListItem } from "../api";
import { useAction } from "../composables/useAction";
import { useBucketList } from "../composables/useBucketList";
import { isGone } from "../errors";

// A bucket list item to edit, or none for a new one. Mounted only while open.
const props = defineProps<{ item?: BucketListItem }>();

const emit = defineEmits<{ close: [] }>();

const { createBucketListItem, updateBucketListItem, removeBucketListItem } =
  useBucketList();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same item.
const id = props.item?.id ?? crypto.randomUUID();
const text = ref(props.item?.text ?? "");

async function create() {
  await createBucketListItem({ id, text: text.value.trim() });
}

async function edit(item: BucketListItem) {
  const next = text.value.trim();
  if (next === item.text) return;

  try {
    await updateBucketListItem(id, { text: next });
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This item was deleted.", { cause: e });
  }
}

const saving = ref(false);

async function save() {
  const item = props.item;

  saving.value = true;
  const saved = await attemptOnce(id, () => (item ? edit(item) : create()));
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
    <div ref="textField" class="phone-bucket-dialog">
      <TextInput v-model="text" aria-label="Item" />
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

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
</style>
