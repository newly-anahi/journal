<script setup lang="ts">
import { Button, Icon, TextInput } from "@journal/ui-common";
import { Plus } from "lucide-vue-next";
import { ref } from "vue";

import type { BucketListItem as Item, Tag } from "../api";
import BucketListItem from "./BucketListItem.vue";

// The done-today section (no add-input, just the rows) or the regular list
// (rows plus an "add to the list" input) -- same item/done split as
// BucketListItem itself, one component instead of two near-duplicates.
defineProps<{ items: Item[]; allTags: Tag[]; done: boolean }>();

const emit = defineEmits<{
  toggle: [item: Item];
  remove: [id: string];
  addTag: [item: Item, tagId: string];
  removeTag: [item: Item, tagId: string];
  addItem: [text: string];
}>();

const newItemText = ref("");

function addItem() {
  const text = newItemText.value.trim();
  if (!text) return;
  emit("addItem", text);
  newItemText.value = "";
}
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

    <div class="new-item">
      <TextInput
        v-model="newItemText"
        placeholder="Add to the list..."
        @keyup.enter="addItem"
      />
      <Button @click="addItem">
        <Icon :icon="Plus" :size="14" />
        Add
      </Button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.item-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.new-item {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;

  .text-input {
    flex: 1;
  }
}
.done-section {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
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
