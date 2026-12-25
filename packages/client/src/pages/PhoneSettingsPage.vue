<script setup lang="ts">
import { Alert, Button, Modal, TagChip, useTheme } from "@journal/ui-common";
import { ref } from "vue";

import ReminderList from "../components/ReminderList.vue";
import { useAction } from "../composables/useAction";
import { useAuth } from "../composables/useAuth";
import { useUnsentRecordings } from "../composables/useRecordings";
import { flushDrafts, hasUnsavedDrafts } from "../drafts";
import { downloadEntriesMarkdown } from "../export";
import { reminderAvailable } from "../shell";
import { unsavedLockQuestion } from "../unsaved";

const SAVE_WAIT_MS = 5000;

const { theme, setTheme } = useTheme();

// ============= Export =============

const { error: exportError, attempt } = useAction();

function exportEntries() {
  return attempt(downloadEntriesMarkdown);
}

// ============= Lock =============

const { lock } = useAuth();
const { unsentCount } = useUnsentRecordings();
const saving = ref(false);
const locking = ref(false);
const asking = ref(false);
const question = ref("");

async function lockNow() {
  if (locking.value) return;

  locking.value = true;
  // The next unlock opens today.
  await lock("/journal");
}

async function saveThenLock() {
  if (saving.value || locking.value) return;

  saving.value = true;
  const waited = new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS));
  await Promise.race([flushDrafts(), waited]);
  saving.value = false;

  const hasText = hasUnsavedDrafts();
  if (!hasText && unsentCount.value === 0) return lockNow();

  question.value = unsavedLockQuestion(hasText, unsentCount.value);
  asking.value = true;
}
</script>

<template>
  <div class="phone-settings">
    <section v-if="reminderAvailable" class="settings-section">
      <h2>Notifications</h2>
      <ReminderList />
    </section>
    <section class="settings-section">
      <h2>Appearance</h2>
      <div class="settings-row" role="group" aria-label="Appearance">
        <TagChip
          :active="theme === 'light'"
          :aria-pressed="theme === 'light'"
          @click="setTheme('light')"
        >
          Light
        </TagChip>
        <TagChip
          :active="theme === 'dark'"
          :aria-pressed="theme === 'dark'"
          @click="setTheme('dark')"
        >
          Dark
        </TagChip>
      </div>
    </section>
    <section class="settings-section">
      <h2>All diary pages</h2>
      <div class="settings-row">
        <Button @click="exportEntries">Export</Button>
      </div>
      <Alert v-if="exportError !== null">{{ exportError }}</Alert>
    </section>
    <section class="settings-section">
      <h2>Lock the journal</h2>
      <div class="settings-row">
        <Button :disabled="saving || locking" @click="saveThenLock">
          {{ saving ? "Saving..." : "Lock" }}
        </Button>
      </div>
      <p class="note">You'll need your passphrase again</p>
    </section>
    <Modal v-model="asking">
      <p class="question">{{ question }}</p>
      <div class="answers">
        <Button @click="asking = false">Cancel</Button>
        <Button variant="danger" :disabled="locking" @click="lockNow">
          Lock and lose it
        </Button>
      </div>
    </Modal>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.phone-settings {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 1rem;
}
.settings-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;

  h2 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 1.1rem;
    color: var(--color-text);
  }
}
.settings-row {
  display: flex;
  gap: 0.5rem;
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.question {
  margin: 0 0 1.5rem;
  color: var(--color-text);
}
.answers {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  // The modal is teleported out of the phone layout, so sizes are set here.
  .button {
    min-height: r.$touch-target;
  }
}
</style>
