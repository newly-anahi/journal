<script setup lang="ts">
import { Confirm, Icon, IconButton, TagChip } from "@journal/ui-common";
import { Check, Trash2, Undo2 } from "lucide-vue-next";
import { computed, ref } from "vue";

import type { BucketListItem as Item, Tag } from "../api";

// One row -- either the not-done list (editable tags, "+ tag" picker) or the
// "Done today" section (read-only tags, undo instead of log). Owns no data,
// just emits intent, the parent (BucketListPanel) owns the actual mutations.
const props = defineProps<{ item: Item; allTags: Tag[]; done: boolean }>();

const emit = defineEmits<{
  toggle: [];
  remove: [];
  addTag: [tagId: string];
  removeTag: [tagId: string];
}>();

const showTagPicker = ref(false);

// allTags is already sorted by name, so both lists keep that order.
const assignedTags = computed(() => {
  return props.allTags.filter((tag) => props.item.tag_ids.includes(tag.id));
});

const unassignedTags = computed(() => {
  return props.allTags.filter((tag) => !props.item.tag_ids.includes(tag.id));
});

function pickTag(tagId: string) {
  showTagPicker.value = false;
  emit("addTag", tagId);
}
</script>

<template>
  <div class="item">
    <div class="item-main">
      <IconButton
        :title="done ? 'Undo -- not done today' : 'Done today'"
        @click="emit('toggle')"
      >
        <Icon :icon="done ? Undo2 : Check" :size="15" />
      </IconButton>
      <span class="item-text" :class="{ 'done-text': done }">{{
        item.text
      }}</span>
      <Confirm
        title="Delete this item?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton variant="danger" title="Delete" @click="emit('remove')">
          <Icon :icon="Trash2" :size="15" />
        </IconButton>
      </Confirm>
    </div>

    <div v-if="done" class="item-tags">
      <TagChip v-for="tag in assignedTags" :key="tag.id">{{
        tag.name
      }}</TagChip>
    </div>

    <div v-else-if="allTags.length > 0" class="item-tags">
      <TagChip
        v-for="tag in assignedTags"
        :key="tag.id"
        @click="emit('removeTag', tag.id)"
      >
        {{ tag.name }} &times;
      </TagChip>
      <TagChip v-if="!showTagPicker" ghost @click="showTagPicker = true">
        + tag
      </TagChip>
      <template v-else>
        <TagChip
          v-for="tag in unassignedTags"
          :key="tag.id"
          @click="pickTag(tag.id)"
        >
          {{ tag.name }}
        </TagChip>
        <TagChip ghost @click="showTagPicker = false">done</TagChip>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
.item {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.item-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.item-text {
  flex: 1;
  min-width: 0;

  &.done-text {
    color: var(--color-text-muted);
  }
}
.item-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  padding-left: 2.25rem;
}
</style>
