<script setup lang="ts">
import { TagChip } from "@journal/ui-common";

import type { PromptGroup } from "../api";

// The prompt groups as toggle chips. The owner holds the selection and loads
// the groups; this only shows them and reports a toggle.
defineProps<{ groups: PromptGroup[]; selectedIds: string[] }>();

defineEmits<{ toggle: [groupId: string] }>();
</script>

<template>
  <div class="group-chips">
    <TagChip
      v-for="group in groups"
      :key="group.id"
      :active="selectedIds.includes(group.id)"
      :aria-pressed="selectedIds.includes(group.id)"
      @click="$emit('toggle', group.id)"
    >
      {{ group.name }}
    </TagChip>
    <p v-if="groups.length === 0" class="note">
      No groups yet. Create one on the Prompts screen.
    </p>
  </div>
</template>

<style scoped lang="scss">
.group-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: center;
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
