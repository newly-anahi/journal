<script setup lang="ts">
import { AddInput, Alert, Button, Icon } from "@journal/ui-common";
import { Plus } from "lucide-vue-next";
import { ref, toRef } from "vue";

import { api, type PromptGroup } from "../api";
import { usePromptResponses } from "../composables/usePromptResponses";
import PromptResponseItem from "./PromptResponseItem.vue";

const props = defineProps<{ entryId: string }>();

// EntryDetail is keyed by entry id and Tabs keeps this panel mounted, so it
// loads once per entry.
const {
  responses,
  loadError,
  error,
  attempt,
  addPrompt,
  addGroups,
  removePrompt,
} = usePromptResponses(toRef(() => props.entryId));
const groups = ref<PromptGroup[]>([]);
const pickingGroup = ref(false);
const attaching = ref(false);

async function togglePicker() {
  pickingGroup.value = !pickingGroup.value;
  if (!pickingGroup.value) return;

  await attempt(async () => {
    groups.value = await api.promptGroup.list();
  });
}

async function addGroup(groupId: string) {
  if (attaching.value) return;

  attaching.value = true;
  if (await addGroups([groupId])) pickingGroup.value = false;
  attaching.value = false;
}
</script>

<template>
  <section class="prompts-panel">
    <header class="panel-header">
      <h2>Prompts</h2>
      <Button @click="togglePicker">
        <Icon :icon="Plus" :size="14" />
        Add group
      </Button>
    </header>
    <div v-if="pickingGroup" class="group-picker">
      <p v-if="groups.length === 0" class="note">
        No groups yet. Create one on the Prompts screen.
      </p>
      <Button
        v-for="group in groups"
        :key="group.id"
        :disabled="attaching"
        @click="addGroup(group.id)"
      >
        {{ group.name }}
      </Button>
    </div>
    <Alert v-if="loadError !== null">{{ loadError }}</Alert>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <div class="response-list">
      <PromptResponseItem
        v-for="item in responses"
        :id="item.id"
        :key="item.id"
        :prompt-text="item.prompt_text"
        :response="item.response"
        @remove="removePrompt(item.id)"
      />
      <AddInput placeholder="Add a prompt for this entry..." :add="addPrompt" />
    </div>
  </section>
</template>

<style scoped lang="scss">
.prompts-panel {
  height: 100%;
  overflow-y: auto;
  padding: 1.5rem;
  box-sizing: border-box;

  h2 {
    font-family: var(--font-serif);
    font-size: 1.1rem;
    margin: 0;
    color: var(--color-text);
  }
}
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.group-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.response-list {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}
</style>
