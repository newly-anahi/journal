<script setup lang="ts">
import { Alert, Button, Icon, TextInput } from "@journal/ui-common";
import { Plus } from "lucide-vue-next";
import { computed, ref } from "vue";

import { api, type Prompt, type PromptGroup } from "../api";
import PromptGroupCard from "../components/PromptGroupCard.vue";
import { useAction } from "../composables/useAction";
import { sortByName } from "../sort";

const { error, attempt } = useAction();
const groups = ref<PromptGroup[]>([]);
const prompts = ref<Prompt[]>([]);
const loaded = ref(false);
const creatingGroup = ref(false);
const newGroupName = ref("");
const newGroupDescription = ref("");

// The page owns the bank's data, loaded on every visit (the bank is only
// edited here, so nothing else holds a copy).
function loadBank() {
  return attempt(async () => {
    [groups.value, prompts.value] = await Promise.all([
      api.promptGroup.list(),
      api.prompt.list(),
    ]);
    loaded.value = true;
  });
}
loadBank();

const promptsByGroup = computed(() => {
  const map = new Map<string, Prompt[]>();
  for (const prompt of prompts.value) {
    const list = map.get(prompt.group_id) ?? [];
    list.push(prompt);
    map.set(prompt.group_id, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.position - b.position);
  }
  return map;
});

async function createGroup() {
  const name = newGroupName.value.trim();
  if (name === "" || creatingGroup.value) return;

  const description = newGroupDescription.value.trim();

  creatingGroup.value = true;
  await attempt(async () => {
    const group = await api.promptGroup.create({
      name,
      description: description === "" ? null : description,
    });
    groups.value = sortByName([...groups.value, group]);
    newGroupName.value = "";
    newGroupDescription.value = "";
  });
  creatingGroup.value = false;
}

function removeGroup(id: string) {
  return attempt(async () => {
    await api.promptGroup.remove(id);
    groups.value = groups.value.filter((g) => g.id !== id);
    prompts.value = prompts.value.filter((p) => p.group_id !== id);
  });
}

function addPrompt(groupId: string, text: string) {
  return attempt(async () => {
    const prompt = await api.prompt.create({ group_id: groupId, text });
    prompts.value.push(prompt);
  });
}

function removePrompt(id: string) {
  return attempt(async () => {
    await api.prompt.remove(id);
    prompts.value = prompts.value.filter((p) => p.id !== id);
  });
}
</script>

<template>
  <div class="prompts-page">
    <h1>Prompts</h1>
    <Alert v-if="error !== null">{{ error }}</Alert>

    <p v-if="loaded && groups.length === 0" class="note">
      No groups yet. Add one below.
    </p>
    <PromptGroupCard
      v-for="group in groups"
      :key="group.id"
      :group="group"
      :prompts="promptsByGroup.get(group.id) ?? []"
      :add-prompt="(text) => addPrompt(group.id, text)"
      @remove-group="removeGroup(group.id)"
      @remove-prompt="removePrompt"
    />

    <div class="new-group">
      <TextInput
        v-model="newGroupName"
        placeholder="New group name"
        @keyup.enter="createGroup"
      />
      <TextInput
        v-model="newGroupDescription"
        placeholder="Description (optional)"
        @keyup.enter="createGroup"
      />
      <Button variant="accent" :disabled="creatingGroup" @click="createGroup">
        <Icon :icon="Plus" />
        New group
      </Button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.prompts-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  font-family: var(--font-sans);
  color: var(--color-text);

  @include r.phone {
    padding: 1rem;
  }

  h1 {
    font-family: var(--font-serif);
    font-size: 1.5rem;
    margin: 0;
  }
}
.note {
  margin: 0;
  color: var(--color-text-muted);
}
.new-group {
  display: flex;
  gap: 0.5rem;
  align-items: center;

  > .text-input {
    flex: 1;
    min-width: 0;
  }

  @include r.phone {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
