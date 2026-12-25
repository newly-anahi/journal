<script setup lang="ts">
import { Button, Modal, TagChip } from "@journal/ui-common";

import type { BucketListItem } from "../api";
import { useBucketList } from "../composables/useBucketList";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// One bucket list item's tags, each tap saved. Mounted only while open.
defineProps<{ item: BucketListItem }>();

const emit = defineEmits<{ close: [] }>();

const { tags, isTagged, tapTag, hasFailedTags, retryTags } = useBucketList();
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-tags-dialog">
      <p class="item-text">{{ item.text }}</p>
      <p v-if="tags.length === 0" class="note">No tags yet</p>
      <div v-else class="chips">
        <TagChip
          v-for="tag in tags"
          :key="tag.id"
          :active="isTagged(item, tag.id)"
          :aria-pressed="isTagged(item, tag.id)"
          @click="tapTag(item.id, tag.id, !isTagged(item, tag.id))"
        >
          {{ tag.name }}
        </TagChip>
      </div>
      <PhoneNotSaved
        v-if="hasFailedTags(item.id)"
        @retry="retryTags(item.id)"
      />
      <Button variant="accent" @click="emit('close')">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-tags-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .tag-chip {
    min-height: r.$touch-target;
  }
}
.item-text {
  margin: 0;
  overflow-wrap: anywhere;
}
.note {
  @include p.note;
  margin: 0;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
