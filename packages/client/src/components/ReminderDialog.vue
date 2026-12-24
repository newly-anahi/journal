<script setup lang="ts">
import { Alert, Button, Modal } from "@journal/ui-common";
import { ref, watch } from "vue";

import { useReminders } from "../composables/useReminders";
import { formatWeekdays } from "../dates";
import type { Reminder } from "../reminders";
import ReminderForm from "./ReminderForm.vue";

const open = defineModel<boolean>({ required: true });
const { reminders, blocked, inexact, error, saveReminder, allowExactAlarms } =
  useReminders();

// The form takes the list's place, in the same modal.
const editing = ref<Reminder | "new" | null>(null);

watch(open, () => {
  editing.value = null;
});

function setOn(reminder: Reminder, event: Event) {
  const { checked } = event.target as HTMLInputElement;
  saveReminder({ ...reminder, on: checked });
}
</script>

<template>
  <Modal v-model="open">
    <div class="reminders">
      <ReminderForm
        v-if="editing !== null"
        :reminder="editing === 'new' ? undefined : editing"
        @close="editing = null"
      />
      <template v-else>
        <ul v-if="reminders.length > 0" class="list">
          <li v-for="reminder in reminders" :key="reminder.id" class="row">
            <button type="button" class="edit" @click="editing = reminder">
              <span class="when">
                {{ reminder.time }} · {{ formatWeekdays(reminder.days) }}
              </span>
              <span>{{ reminder.text }}</span>
            </button>
            <label class="switch">
              <input
                type="checkbox"
                :checked="reminder.on"
                :aria-label="`On: ${reminder.text}`"
                @change="setOn(reminder, $event)"
              />
            </label>
          </li>
        </ul>
        <span class="hint">The text shows on the lock screen.</span>
        <template v-if="inexact">
          <span class="hint">Reminders can arrive late.</span>
          <Button @click="allowExactAlarms">Allow exact time</Button>
        </template>
      </template>
      <Alert v-if="blocked">
        Allow notifications for Journal in Android settings.
      </Alert>
      <Alert v-if="error !== null">{{ error }}</Alert>
      <div v-if="editing === null" class="actions">
        <Button @click="open = false">Close</Button>
        <Button variant="accent" @click="editing = 'new'">Add reminder</Button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
// It doesn't scroll by itself: the height leaves room for its padding.
.reminders {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: calc(100dvh - 5rem);
  overflow-y: auto;
  color: var(--color-text);

  > * {
    flex-shrink: 0;
  }

  .button {
    min-height: r.$touch-target;
  }
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--color-border);
}
.edit {
  flex: 1;
  min-width: 0;
  min-height: r.$touch-target;
  display: flex;
  flex-direction: column;
  padding: 0.5rem 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.when,
.hint {
  font-size: 0.875rem;
  color: var(--color-text-muted);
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
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
