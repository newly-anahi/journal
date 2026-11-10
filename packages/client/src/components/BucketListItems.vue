<script setup lang="ts">
import { AddRow } from "@journal/ui-common";

import type { BucketListItem as Item, Tag } from "../api";
import BucketListItem from "./BucketListItem.vue";

// Done-today rows only, or the full list plus an "add to the list" input.
defineProps<{ items: Item[]; allTags: Tag[]; done: boolean }>();

const emit = defineEmits<{
  toggle: [item: Item];
  remove: [id: string];
  addTag: [item: Item, tagId: string];
  removeTag: [item: Item, tagId: string];
  addItem: [text: string];
}>();
</script>

<template>
  <div v-if="done && items.length > 0" class="done-section">
    <p class="section-label">Done today</p>
    <BucketListItem
      v-for="item in items"
      :key="item.id"
      :item="item"
      :all-tags="allTags"
      done
      @toggle="emit('toggle', item)"
      @remove="emit('remove', item.id)"
    />
  </div>

  <div v-if="!done" class="item-list">
    <BucketListItem
      v-for="item in items"
      :key="item.id"
      :item="item"
      :all-tags="allTags"
      :done="false"
      @toggle="emit('toggle', item)"
      @remove="emit('remove', item.id)"
      @add-tag="(tagId) => emit('addTag', item, tagId)"
      @remove-tag="(tagId) => emit('removeTag', item, tagId)"
    />

    <AddRow
      class="new-item"
      placeholder="Add to the list..."
      @add="emit('addItem', $event)"
    />
  </div>
</template>

<style scoped lang="scss">
.item-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.new-item {
  margin-top: 0.5rem;
}
.done-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--color-border-soft);
}
.section-label {
  margin: 0;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}
</style>
