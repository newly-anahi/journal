<script setup lang="ts">
import { AddRow, Alert, Button, Icon } from "@journal/ui-common";
import { Plus } from "lucide-vue-next";
import { ref } from "vue";

import { api, type PromptGroup, type PromptResponse } from "../api";
import { useAction } from "../composables/useAction";
import PromptResponseItem from "./PromptResponseItem.vue";

const props = defineProps<{ entryId: string }>();

const { error, attempt } = useAction();
const responses = ref<PromptResponse[]>([]);
const groups = ref<PromptGroup[]>([]);
const pickingGroup = ref(false);
const attaching = ref(false);

// EntryDetail is keyed by entry id and Tabs keeps this panel mounted, so it
// loads once per entry.
attempt(async () => {
  responses.value = await api.promptResponse.listForEntry(props.entryId);
});

// Clearing a response back to blank reverts it to "unanswered" (null),
// rather than persisting an empty-string answer. The item keeps its own
// draft, so the saved text only updates the list, never the textarea.
async function saveResponse(id: string, text: string): Promise<boolean> {
  return attempt(async () => {
    const saved = await api.promptResponse.update(id, {
      response: text.trim() === "" ? null : text,
    });
    const index = responses.value.findIndex((item) => item.id === id);
    if (index !== -1) responses.value[index] = saved;
  });
}

// A one-off prompt typed onto this entry, not from the prompt bank.
function addPrompt(text: string) {
  return attempt(async () => {
    const created = await api.promptResponse.create(props.entryId, {
      prompt_text: text,
    });
    responses.value.push(created);
  });
}

// Attaches a copy of every prompt in the group. Attaching a group again adds
// its prompts again: the panel doesn't track which groups are already here.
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
  await attempt(async () => {
    const created = await api.entry.addPromptGroup(props.entryId, {
      group_id: groupId,
    });
    responses.value.push(...created);
    pickingGroup.value = false;
  });
  attaching.value = false;
}

function removePrompt(id: string) {
  return attempt(async () => {
    await api.promptResponse.remove(id);
    responses.value = responses.value.filter((item) => item.id !== id);
  });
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
    <Alert v-if="error !== null">{{ error }}</Alert>
    <div class="response-list">
      <PromptResponseItem
        v-for="item in responses"
        :id="item.id"
        :key="item.id"
        :prompt-text="item.prompt_text"
        :response="item.response"
        :save="(text) => saveResponse(item.id, text)"
        @remove="removePrompt(item.id)"
      />
      <AddRow placeholder="Add a prompt for this entry..." @add="addPrompt" />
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
