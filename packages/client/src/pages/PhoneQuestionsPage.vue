<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { ref } from "vue";

import { api, type PromptGroup } from "../api";
import GroupPicker from "../components/GroupPicker.vue";
import QuestionPager from "../components/QuestionPager.vue";
import { injectPromptResponses } from "../composables/usePromptResponses";
import { sortByName } from "../sort";

// PhoneDayEntry loads the day's responses; a day without any asks for groups.
const { responses, loaded, error, attempt, saveResponse, addGroups } =
  injectPromptResponses();

const picking = ref(false);
const groups = ref<PromptGroup[]>([]);
const groupsLoaded = ref(false);
const selectedIds = ref<string[]>([]);
const attaching = ref(false);

async function openPicker() {
  picking.value = true;

  groupsLoaded.value = await attempt(async () => {
    groups.value = sortByName(await api.promptGroup.list());
  });
}

function toggleGroup(id: string) {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((selected) => selected !== id)
    : [...selectedIds.value, id];
}

// On success the responses fill and the pager replaces this screen.
async function attach() {
  if (attaching.value) return;

  attaching.value = true;
  await addGroups(selectedIds.value);
  attaching.value = false;
}
</script>

<template>
  <div class="phone-questions">
    <Alert v-if="error !== null" class="error">{{ error }}</Alert>
    <QuestionPager
      v-if="responses.length > 0"
      :responses="responses"
      :save="saveResponse"
    />
    <section v-else-if="loaded" class="empty-state">
      <p class="note">No questions for this day.</p>
      <template v-if="picking">
        <GroupPicker
          v-if="groupsLoaded"
          :groups="groups"
          :selected-ids="selectedIds"
          @toggle="toggleGroup"
        />
        <Button
          variant="accent"
          :disabled="!groupsLoaded || selectedIds.length === 0 || attaching"
          @click="attach"
        >
          Add
        </Button>
      </template>
      <Button v-else variant="accent" @click="openPicker">Add questions</Button>
    </section>
  </div>
</template>

<style scoped lang="scss">
.phone-questions {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.error {
  margin: 0.5rem 1rem 0;
}
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  font-family: var(--font-sans);
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
