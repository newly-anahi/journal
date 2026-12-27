<script setup lang="ts">
import {
  AskDialog,
  Button,
  Choice,
  ListRow,
  Section,
  TextInput,
  useTheme,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import CalendarCheck from "../components/CalendarCheck.vue";
import ExportButton from "../components/ExportButton.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAuth } from "../composables/useAuth";
import { sendAllUnsent, useUnsent } from "../composables/useUploads";
import { formatWeekOf } from "../dates";
import { flushDrafts, hasUnsavedDrafts } from "../drafts";
import { exportRangeOf, type ExportRange } from "../export";
import { saveAll } from "../pageSave";
import { calendarEventsAvailable } from "../shell";
import { unsavedLockQuestion } from "../unsaved";

const SAVE_WAIT_MS = 5000;

const { theme, setTheme } = useTheme();

const THEMES = [
  { value: "light" as const, label: "Light" },
  { value: "dark" as const, label: "Dark" },
];

// ============= Export =============

const EXPORT_CHOICES: { value: ExportRange["kind"]; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "week", label: "A week" },
  { value: "day", label: "A day" },
];

const today = DateTime.now().toISODate();
const exportKind = ref<ExportRange["kind"]>("all");
const exportDate = ref(today);
const exportRange = computed(() =>
  exportRangeOf(exportKind.value, exportDate.value),
);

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
  const sent = Promise.all([flushDrafts(), sendAllUnsent()]);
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
    <Section title="Export">
      <div class="export">
        <Choice
          v-model="exportKind"
          :options="EXPORT_CHOICES"
          label="What to export"
        />
        <template v-if="exportKind !== 'all'">
          <TextInput v-model="exportDate" type="date" aria-label="Date" />
          <p v-if="exportRange?.kind === 'week'" class="week">
            {{ formatWeekOf(exportRange.start, today) }}
          </p>
        </template>
        <!-- Keyed: a message about one range goes with it. -->
        <ExportButton
          :key="JSON.stringify(exportRange)"
          label="Export"
          :range="exportRange"
          :save="saveAll"
        />
      </div>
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
@use "../styles/phone" as p;

.phone-settings {
  display: flex;
  flex-direction: column;
}
.export {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
.week {
  @include p.note;
  margin: 0;
}
.theme {
  flex-shrink: 0;
  width: 10rem;
}
</style>
