<script setup lang="ts">
import { TagChip, TextInput } from "@journal/ui-common";
import { ref } from "vue";

import type { Tag } from "../api";
import { useBucketList } from "../composables/useBucketList";

// Tag filter chips plus inline "+ tag" creation. v-model is the set of
// selected (active-filter) tag ids -- mutated in place, same reactive-Set
// pattern the standalone version used, see vue-components.md.
defineProps<{ tags: Tag[] }>();
const selected = defineModel<Set<string>>({ required: true });

const emit = defineEmits<{ error: [message: string] }>();

const { createTag } = useBucketList();
const showNewTag = ref(false);
const newTagName = ref("");

function toggle(tagId: string) {
  if (selected.value.has(tagId)) {
    selected.value.delete(tagId);
  } else {
    selected.value.add(tagId);
  }
}

async function addTag() {
  const name = newTagName.value.trim();
  if (!name) return;
  try {
    await createTag(name);
    newTagName.value = "";
    showNewTag.value = false;
  } catch (e) {
    emit("error", e instanceof Error ? e.message : String(e));
  }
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
  gap: 0.35rem;
}
.new-tag-input {
  width: 8rem;
}
</style>
