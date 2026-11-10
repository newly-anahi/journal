<script setup lang="ts">
import { AddRow, Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2, X } from "lucide-vue-next";

import type { Prompt, PromptGroup } from "../api";

// One prompt-bank group with its prompts. Emits intent, owns no data.
defineProps<{ group: PromptGroup; prompts: Prompt[] }>();

const emit = defineEmits<{
  removeGroup: [];
  addPrompt: [text: string];
  removePrompt: [id: string];
}>();
</script>

<template>
  <div class="group-card">
    <div class="group-header">
      <div class="group-title">
        <span class="group-name">{{ group.name }}</span>
        <span
          v-if="(group.description ?? '') !== ''"
          class="group-description"
          >{{ group.description }}</span
        >
      </div>
      <Confirm
        title="Delete this group?"
        :message="`Every prompt in &quot;${group.name}&quot; will be removed too.`"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton
          variant="danger"
          aria-label="Delete group"
          @click="emit('removeGroup')"
        >
          <Icon :icon="Trash2" :size="14" />
        </IconButton>
      </Confirm>
    </div>

    <ul v-if="prompts.length > 0" class="prompt-list">
      <li v-for="prompt in prompts" :key="prompt.id">
        <span>{{ prompt.text }}</span>
        <Confirm
          title="Delete this prompt?"
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            aria-label="Delete prompt"
            @click="emit('removePrompt', prompt.id)"
          >
            <Icon :icon="X" :size="14" />
          </IconButton>
        </Confirm>
      </li>
    </ul>

    <AddRow
      class="add-prompt"
      placeholder="Add a prompt..."
      @add="emit('addPrompt', $event)"
    />
  </div>
</template>

<style scoped lang="scss">
.group-card {
  border: 1px solid var(--color-border-soft);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  padding: 1rem;
}
.group-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.group-title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.group-name {
  font-weight: 600;
}
.group-description {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}
.prompt-list {
  list-style: none;
  margin: 0.75rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.875rem;
    padding: 0.25rem 0.5rem;
    border-radius: var(--radius-sm);
    background: var(--color-surface);
  }
}
.add-prompt {
  margin-top: 0.75rem;
}
</style>
