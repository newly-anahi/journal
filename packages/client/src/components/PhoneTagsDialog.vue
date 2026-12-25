<script setup lang="ts">
import { Modal, TagChip } from "@journal/ui-common";
import { shallowReactive } from "vue";

import type { BucketListItem } from "../api";
import { useBucketList } from "../composables/useBucketList";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// One bucket list item's tags, each tap saved. Mounted only while open.
const props = defineProps<{ item: BucketListItem }>();

const emit = defineEmits<{ close: [] }>();

const { tags, setBucketListItemTag } = useBucketList();

// The taps on their way, and the ones that failed: tag id to whether tagged.
const pending = shallowReactive(new Map<string, { tagged: boolean }>());
const failed = shallowReactive(new Map<string, boolean>());

function isTagged(tagId: string): boolean {
  return pending.get(tagId)?.tagged ?? props.item.tag_ids.includes(tagId);
}

async function save(tagId: string, tagged: boolean) {
  const tap = { tagged };
  pending.set(tagId, tap);
  failed.delete(tagId);

  let saved = true;
  try {
    await setBucketListItemTag(props.item.id, tagId, tagged);
  } catch {
    saved = false;
  }

  // A later tap on this tag decides what shows.
  if (pending.get(tagId) !== tap) return;

  pending.delete(tagId);
  if (!saved) failed.set(tagId, tagged);
}

function retry() {
  for (const [tagId, tagged] of [...failed]) {
    save(tagId, tagged);
  }
}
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
          :active="isTagged(tag.id)"
          :aria-pressed="isTagged(tag.id)"
          @click="save(tag.id, !isTagged(tag.id))"
        >
          {{ tag.name }}
        </TagChip>
      </div>
      <PhoneNotSaved v-if="failed.size > 0" @retry="retry" />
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
