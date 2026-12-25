<script setup lang="ts">
import { Button, Confirm, Modal } from "@journal/ui-common";
import { shallowReactive } from "vue";

import { useBucketList } from "../composables/useBucketList";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// Every tag, each with its delete. Mounted only while open.
const emit = defineEmits<{ close: [] }>();

const { tags, removeTag } = useBucketList();

// The tags being deleted, and those that failed.
const deleting = shallowReactive(new Set<string>());
const failed = shallowReactive(new Set<string>());

async function remove(id: string) {
  if (deleting.has(id)) return;

  deleting.add(id);
  failed.delete(id);
  try {
    await removeTag(id);
  } catch {
    failed.add(id);
  }
  deleting.delete(id);
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-edit-tags-dialog">
      <p v-if="tags.length === 0" class="note">No tags yet</p>
      <div v-for="tag in tags" :key="tag.id" class="tag">
        <div class="line">
          <span class="name">{{ tag.name }}</span>
          <Confirm
            title="Delete this tag?"
            message="It comes off every item that has it"
            confirm-label="Delete"
            variant="danger"
          >
            <Button
              variant="danger"
              :aria-label="`Delete ${tag.name}`"
              :disabled="deleting.has(tag.id)"
              @click="remove(tag.id)"
            >
              Delete
            </Button>
          </Confirm>
        </div>
        <PhoneNotSaved
          v-if="failed.has(tag.id)"
          message="Not deleted."
          @retry="remove(tag.id)"
        />
      </div>
      <Button variant="accent" @click="emit('close')">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-edit-tags-dialog {
  display: flex;
  flex-direction: column;
  max-height: 60dvh;
  overflow-y: auto;
  color: var(--color-text);

  .button {
    min-height: r.$touch-target;
  }
}
.tag:not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.line {
  @include p.row;
}
.name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
