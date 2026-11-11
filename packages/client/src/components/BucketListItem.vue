<script setup lang="ts">
import { Confirm, Icon, IconButton, TagChip } from "@journal/ui-common";
import { Check, Trash2, Undo2 } from "lucide-vue-next";
import { computed, ref } from "vue";

import type { BucketListItem as Item, Tag } from "../api";

// One row, not-done (editable tags) or done today (read-only tags, undo). Emits intent, owns no data.
// previousCount, when above zero, notes the completions on other days.
const props = defineProps<{
  item: Item;
  allTags: Tag[];
  done: boolean;
  previousCount?: number;
}>();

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
      <span class="item-text" :class="{ 'done-text': done }">
        {{ item.text }}
        <small v-if="previousCount !== undefined && previousCount > 0">
          Done {{ previousCount }} {{ previousCount === 1 ? "time" : "times" }}
          before
        </small>
      </span>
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

    <div v-if="done && assignedTags.length > 0" class="item-tags">
      <TagChip v-for="tag in assignedTags" :key="tag.id">{{
        tag.name
      }}</TagChip>
    </div>

    <div v-else-if="!done && allTags.length > 0" class="item-tags">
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
  gap: 0.25rem;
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

  small {
    display: block;
    font-size: 0.75rem;
    color: var(--color-text-muted);
  }
}
.item-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding-left: 2.25rem;
}
</style>
