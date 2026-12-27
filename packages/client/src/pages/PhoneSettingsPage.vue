<script setup lang="ts">
import {
  AskDialog,
  Button,
  Choice,
  ListRow,
  Section,
  useTheme,
} from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import CalendarCheck from "../components/CalendarCheck.vue";
import ExportButton from "../components/ExportButton.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAuth } from "../composables/useAuth";
import { sendUnsentOf, useUnsent } from "../composables/useUploads";
import { flushDrafts, hasUnsavedDrafts } from "../drafts";
import { saveAll } from "../pageSave";
import { calendarEventsAvailable } from "../shell";
import { unsavedLockQuestion } from "../unsaved";

const SAVE_WAIT_MS = 5000;

const { theme, setTheme } = useTheme();

const THEMES = [
  { value: "light" as const, label: "Light" },
  { value: "dark" as const, label: "Dark" },
];

// ============= Lock =============

const { lock } = useAuth();
const { unsentCounts } = useUnsent();
const saving = ref(false);
const locking = ref(false);
const asking = ref(false);

const hasText = computed(() => hasUnsavedDrafts("text"));
const hasChanges = computed(() => hasUnsavedDrafts("changes"));
const hasFiles = computed(
  () => unsentCounts.value.notes + unsentCounts.value.photos > 0,
);
const isAllSaved = computed(
  () => !hasText.value && !hasChanges.value && !hasFiles.value,
);
// Follows what lands while it's up.
const question = computed(() => {
  if (isAllSaved.value) return "";

  return unsavedLockQuestion(
    hasText.value,
    hasChanges.value,
    unsentCounts.value,
  );
});

async function lockNow() {
  if (locking.value) return;

  locking.value = true;
  // The next unlock opens today.
  await lock();
}

async function saveThenLock() {
  if (saving.value || locking.value) return;

  saving.value = true;
  const waited = new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS));
  const sent = Promise.all([flushDrafts(), sendUnsentOf("")]);
  await Promise.race([sent, waited]);
  saving.value = false;

  if (isAllSaved.value) return lockNow();

  asking.value = true;
}

// The last of it landed: there is nothing left to ask.
watch(isAllSaved, (isSaved) => {
  if (!isSaved || !asking.value) return;

  asking.value = false;
  lockNow();
});
</script>

<template>
  <PhoneScreen class="phone-settings">
    <Section title="Journal">
      <ListRow>
        Look
        <template #end>
          <Choice
            :model-value="theme"
            :options="THEMES"
            label="Look"
            class="theme"
            @update:model-value="setTheme"
          />
        </template>
      </ListRow>
      <ExportButton
        label="Export all days"
        :range="{ kind: 'all' }"
        :save="saveAll"
      />
      <ListRow>
        Lock
        <template #below>You'll need your passphrase again</template>
        <template #end>
          <Button :disabled="saving || locking" @click="saveThenLock">
            {{ saving ? "Saving..." : locking ? "Locking..." : "Lock" }}
          </Button>
        </template>
      </ListRow>
    </Section>
    <CalendarCheck v-if="calendarEventsAvailable" />
    <AskDialog
      v-model="asking"
      :title="question"
      :confirm-label="locking ? 'Locking...' : 'Lock anyway'"
      variant="danger"
      :busy="locking"
      @confirm="lockNow"
    />
  </PhoneScreen>
</template>

<style scoped lang="scss">
.phone-settings {
  display: flex;
  flex-direction: column;
}
.export-button {
  padding-block: 0.75rem;
}
.theme {
  flex-shrink: 0;
  width: 10rem;
}
</style>
