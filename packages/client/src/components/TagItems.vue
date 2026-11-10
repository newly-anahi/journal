<script setup lang="ts">
import { TagChip, TextInput } from "@journal/ui-common";
import { ref } from "vue";

import type { Tag } from "../api";

// Tag filter chips plus inline "+ tag" creation. v-model: selected tag ids, mutated in place.
defineProps<{ tags: Tag[] }>();
const selected = defineModel<Set<string>>({ required: true });

const emit = defineEmits<{ createTag: [name: string] }>();

const showNewTag = ref(false);
const newTagName = ref("");

function toggle(tagId: string) {
  if (selected.value.has(tagId)) {
    selected.value.delete(tagId);
  } else {
    selected.value.add(tagId);
  }
}

// Clears before emitting, so a repeated Enter creates the tag once.
function addTag() {
  const name = newTagName.value.trim();
  if (name === "") return;

  newTagName.value = "";
  showNewTag.value = false;
  emit("createTag", name);
}
</script>

<template>
  <div class="tag-row">
    <TagChip
      v-for="tag in tags"
      :key="tag.id"
      :active="selected.has(tag.id)"
      @click="toggle(tag.id)"
    >
      {{ tag.name }}
    </TagChip>
    <TagChip v-if="!showNewTag" ghost @click="showNewTag = true">
      + tag
    </TagChip>
    <TextInput
      v-else
      v-model="newTagName"
      placeholder="Tag name..."
      class="new-tag-input"
      @keyup.enter="addTag"
      @blur="showNewTag = false"
    />
  </div>
</template>

<style scoped lang="scss">
.tag-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.new-tag-input {
  width: 8rem;
}
</style>
