<script setup lang="ts">
import {
  Alert,
  Button,
  Modal,
  TagChip,
  TextInput,
  useTheme,
} from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import PhoneSetList from "../components/PhoneSetList.vue";
import ReminderList from "../components/ReminderList.vue";
import { useAction } from "../composables/useAction";
import { useAuth } from "../composables/useAuth";
import { useMorningList } from "../composables/useMorningList";
import { sendClipsOf, useUnsentRecordings } from "../composables/useRecordings";
import { useReminders } from "../composables/useReminders";
import { flushDrafts, hasUnsavedDrafts } from "../drafts";
import { downloadEntriesMarkdown } from "../export";
import { isTime } from "../reminders";
import { notificationSettingsAvailable, reminderAvailable } from "../shell";
import { unsavedLockQuestion } from "../unsaved";

const SAVE_WAIT_MS = 5000;

const { theme, setTheme } = useTheme();

// ============= Notifications =============

const { blocked: remindersBlocked, openSettings } = useReminders();
const {
  available: morningAvailable,
  setting: morning,
  blocked: morningBlocked,
  error: morningError,
  setOn: setMorningOn,
  setTime: setMorningTime,
} = useMorningList();

// A time input is empty while being cleared: the saved time stands.
function changeMorningTime(time: string) {
  if (isTime(time)) setMorningTime(time);
}

async function toggleMorning(event: Event) {
  const input = event.target as HTMLInputElement;

  await setMorningOn(input.checked);
  // Back off when Android refused.
  input.checked = morning.value.on;
}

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
    <section v-if="reminderAvailable" class="settings-section">
      <h2>Notifications</h2>
      <template v-if="remindersBlocked || morningBlocked">
        <Alert>Android doesn't allow Journal's notifications</Alert>
        <div v-if="notificationSettingsAvailable" class="settings-row">
          <Button @click="openSettings">Open Android's settings</Button>
        </div>
      </template>
      <div v-if="morningAvailable" class="morning">
        <span class="morning-label">Morning list of todos</span>
        <TextInput
          :model-value="morning.time"
          type="time"
          aria-label="Morning list time"
          @update:model-value="changeMorningTime"
        />
        <label class="switch">
          <input
            type="checkbox"
            :checked="morning.on"
            aria-label="On: Morning list of todos"
            @change="toggleMorning"
          />
        </label>
      </div>
      <Alert v-if="morningError !== null">{{ morningError }}</Alert>
      <ReminderList />
      <p v-if="morningAvailable" class="note">
        The morning list is what this phone knew when you last had the app open.
      </p>
    </section>
    <section class="settings-section">
      <h2>Question sets</h2>
      <PhoneSetList />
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
        <Button :disabled="exporting" @click="exportEntries">
          {{ exporting ? "Exporting..." : "Export" }}
        </Button>
      </div>
      <Alert v-if="exportError !== null">{{ exportError }}</Alert>
    </section>
    <section class="settings-section">
      <h2>Lock the journal</h2>
      <div class="settings-row">
        <Button :disabled="saving || locking" @click="saveThenLock">
          {{ saving ? "Saving..." : locking ? "Locking..." : "Lock" }}
        </Button>
      </div>
      <p class="note">You'll need your passphrase again</p>
    </section>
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
.morning {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  border-bottom: 1px solid var(--color-border);
}
.morning-label {
  flex: 1;
  min-width: 0;
  color: var(--color-text);
}
.switch {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: r.$touch-target;
  min-height: r.$touch-target;

  input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--color-accent);
  }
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
