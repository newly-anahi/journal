<script setup lang="ts">
import {
  AskDialog,
  Button,
  Choice,
  ListRow,
  PickBox,
  Section,
  useTheme,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";

import ExportButton from "../components/ExportButton.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAuth } from "../composables/useAuth";
import { useUnsent } from "../composables/useUploads";
import { formatHeaderDay, formatWeekOf } from "../dates";
import { hasUnsavedDrafts } from "../drafts";
import { exportRangeOf, type ExportRange } from "../export";
import { isUncounted, unreadable } from "../keptUploads";
import { saveAll } from "../saveAll";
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
// The choice and the date are off while one runs.
const exporting = ref(false);

// ============= Lock =============

const { lock } = useAuth();
const { unsentCounts } = useUnsent();
const saving = ref(false);
const locking = ref(false);
const asking = ref(false);

const hasText = computed(() => hasUnsavedDrafts("text"));
const hasChanges = computed(() => hasUnsavedDrafts("changes"));
// Those no screen has too: Lock drops them.
const fileCounts = computed(() => ({
  notes: unsentCounts.value.notes + unreadable.value.notes,
  photos: unsentCounts.value.photos + unreadable.value.photos,
}));
const hasFiles = computed(
  () =>
    fileCounts.value.notes + fileCounts.value.photos > 0 || isUncounted.value,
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
    fileCounts.value,
    isUncounted.value,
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
  await Promise.race([saveAll(), waited]);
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
        <fieldset class="range" :disabled="exporting">
          <Choice
            v-model="exportKind"
            :options="EXPORT_CHOICES"
            label="What to export"
          />
          <template v-if="exportKind !== 'all'">
            <PickBox
              v-model="exportDate"
              type="date"
              label="Date"
              :words="formatHeaderDay(exportDate, today)"
            />
            <p v-if="exportRange?.kind === 'week'" class="week">
              {{ formatWeekOf(exportRange.start, today) }}
            </p>
          </template>
        </fieldset>
        <!-- Keyed: a message about one range goes with it. -->
        <ExportButton
          :key="JSON.stringify(exportRange)"
          v-model:working="exporting"
          :range="exportRange"
        />
      </div>
    </Section>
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
.export,
.range {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.export {
  padding-block: 0.75rem;
}
// A fieldset only to turn its controls off together.
.range {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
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
