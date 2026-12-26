<script setup lang="ts">
import { Alert, Button, Modal, Chip, useTheme } from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import NotificationList from "../components/NotificationList.vue";
import PhoneSection from "../components/PhoneSection.vue";
import { useAction } from "../composables/useAction";
import { useAuth } from "../composables/useAuth";
import { sendClipsOf, useUnsentRecordings } from "../composables/useRecordings";
import { flushDrafts, hasUnsavedDrafts } from "../drafts";
import { downloadEntriesMarkdown } from "../export";
import { reminderAvailable } from "../shell";
import { unsavedLockQuestion } from "../unsaved";

const SAVE_WAIT_MS = 5000;

const { theme, setTheme } = useTheme();

// ============= Export =============

const { error: exportError, attempt } = useAction();

const exporting = ref(false);

async function exportEntries() {
  if (exporting.value) return;

  exporting.value = true;
  await attempt(downloadEntriesMarkdown);
  exporting.value = false;
}

// ============= Lock =============

const { lock } = useAuth();
const { unsentCount } = useUnsentRecordings();
const saving = ref(false);
const locking = ref(false);
const asking = ref(false);

const hasText = computed(() => hasUnsavedDrafts("text"));
const hasChanges = computed(() => hasUnsavedDrafts("changes"));
const isAllSaved = computed(
  () => !hasText.value && !hasChanges.value && unsentCount.value === 0,
);
// Follows what lands while it's up.
const question = computed(() => {
  if (isAllSaved.value) return "";

  return unsavedLockQuestion(
    hasText.value,
    hasChanges.value,
    unsentCount.value,
  );
});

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
  const sent = Promise.all([flushDrafts(), sendClipsOf("")]);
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
  <div class="phone-settings">
    <NotificationList v-if="reminderAvailable" />
    <PhoneSection title="Appearance">
      <div class="settings-row" role="group" aria-label="Appearance">
        <Chip
          :active="theme === 'light'"
          :aria-pressed="theme === 'light'"
          @click="setTheme('light')"
        >
          Light
        </Chip>
        <Chip
          :active="theme === 'dark'"
          :aria-pressed="theme === 'dark'"
          @click="setTheme('dark')"
        >
          Dark
        </Chip>
      </div>
    </PhoneSection>
    <PhoneSection title="All diary pages">
      <div class="settings-row">
        <Button :disabled="exporting" @click="exportEntries">
          {{ exporting ? "Exporting..." : "Export" }}
        </Button>
      </div>
      <Alert v-if="exportError !== null">{{ exportError }}</Alert>
    </PhoneSection>
    <PhoneSection title="Lock the journal">
      <div class="settings-row">
        <Button :disabled="saving || locking" @click="saveThenLock">
          {{ saving ? "Saving..." : locking ? "Locking..." : "Lock" }}
        </Button>
      </div>
      <p class="note">You'll need your passphrase again</p>
    </PhoneSection>
    <Modal v-model="asking">
      <p class="question">{{ question }}</p>
      <div class="answers">
        <Button @click="asking = false">Cancel</Button>
        <Button variant="danger" :disabled="locking" @click="lockNow">
          {{ locking ? "Locking..." : "Lock and lose it" }}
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
  padding: 0 1rem 1rem;
}
.settings-row {
  display: flex;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
.note {
  margin: 0;
  padding-bottom: 0.75rem;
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
