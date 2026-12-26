<script setup lang="ts">
import { Button, Choice, Modal, Section, useTheme } from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import ExportButton from "../components/ExportButton.vue";
import NotificationList from "../components/NotificationList.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAuth } from "../composables/useAuth";
import { sendClipsOf, useUnsentRecordings } from "../composables/useRecordings";
import { flushDrafts, hasUnsavedDrafts } from "../drafts";
import { saveAll } from "../pageSave";
import { reminderAvailable } from "../shell";
import { unsavedLockQuestion } from "../unsaved";

const SAVE_WAIT_MS = 5000;

const { theme, setTheme } = useTheme();

const THEMES = [
  { value: "light" as const, label: "Light" },
  { value: "dark" as const, label: "Dark" },
];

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
  <PhoneScreen class="phone-settings">
    <NotificationList v-if="reminderAvailable" />
    <Section title="Journal">
      <div class="settings-row">
        <span>Look</span>
        <Choice
          :model-value="theme"
          :options="THEMES"
          label="Look"
          class="control theme"
          @update:model-value="setTheme"
        />
      </div>
      <div class="settings-row">
        <ExportButton
          label="Export all pages"
          :range="{ kind: 'all' }"
          :save="saveAll"
        />
      </div>
      <div class="settings-row">
        <span>Lock</span>
        <Button
          class="control"
          :disabled="saving || locking"
          @click="saveThenLock"
        >
          {{ saving ? "Saving..." : locking ? "Locking..." : "Lock" }}
        </Button>
        <p class="note">You'll need your passphrase again</p>
      </div>
    </Section>
    <Modal v-model="asking">
      <p class="question">{{ question }}</p>
      <div class="answers">
        <Button @click="asking = false">Cancel</Button>
        <Button variant="danger" :disabled="locking" @click="lockNow">
          {{ locking ? "Locking..." : "Lock and lose it" }}
        </Button>
      </div>
    </Modal>
  </PhoneScreen>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.phone-settings {
  display: flex;
  flex-direction: column;
}
.settings-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
.control {
  margin-left: auto;
}
.theme {
  width: 10rem;
}
.note {
  flex-basis: 100%;
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
  text-align: right;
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
