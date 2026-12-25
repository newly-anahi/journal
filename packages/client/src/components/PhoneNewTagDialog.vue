<script setup lang="ts">
import { Alert, Button, Modal, TextInput } from "@journal/ui-common";
import { computed } from "vue";

import { useBucketList } from "../composables/useBucketList";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// A new tag's name. Mounted only while open; closing adds nothing.
const emit = defineEmits<{ close: [] }>();

const { tags, newTag, addNewTag } = useBucketList();

const taken = computed(() =>
  tags.value.some((tag) => tag.name === newTag.text.trim()),
);

async function add() {
  if (taken.value) return;
  if (await addNewTag()) emit("close");
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-new-tag-dialog">
      <TextInput
        v-model="newTag.text"
        aria-label="Tag name"
        @keyup.enter="add"
      />
      <Alert v-if="taken && !newTag.saving">That tag already exists</Alert>
      <PhoneNotSaved v-if="newTag.failed" @retry="add" />
      <Button variant="accent" :disabled="newTag.saving" @click="add">
        {{ newTag.saving ? "Saving..." : "Add" }}
      </Button>
      <Button @click="emit('close')">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-new-tag-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
</style>
