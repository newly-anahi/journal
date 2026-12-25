<script setup lang="ts">
import { Alert, Button, Modal } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import {
  recheckNotifications,
  useReminders,
} from "../composables/useReminders";
import { formatWeekdays } from "../dates";
import type { Reminder } from "../reminders";
import { notificationSettingsAvailable } from "../shell";
import ReminderForm from "./ReminderForm.vue";

const {
  reminders,
  blocked,
  inexact,
  error,
  saveReminder,
  allowExactAlarms,
  openSettings,
} = useReminders();

const editing = ref<Reminder | "new" | null>(null);
const formOpen = computed({
  get: () => editing.value !== null,
  set: (open) => {
    if (!open) editing.value = null;
  },
});

onMounted(recheckNotifications);

function setOn(reminder: Reminder, event: Event) {
  const { checked } = event.target as HTMLInputElement;
  saveReminder({ ...reminder, on: checked });
}
</script>

<template>
  <div class="reminder-list">
    <template v-if="blocked">
      <Alert>Android doesn't allow Journal's notifications</Alert>
      <Button v-if="notificationSettingsAvailable" @click="openSettings">
        Open Android's settings
      </Button>
    </template>
    <Alert v-if="error !== null">{{ error }}</Alert>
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
    <Button @click="editing = 'new'">Add a reminder</Button>
    <span class="hint">These show on your lock screen.</span>
    <template v-if="inexact">
      <span class="hint">Reminders can arrive late.</span>
      <Button @click="allowExactAlarms">Allow exact time</Button>
    </template>
    <Modal v-model="formOpen">
      <div class="form-dialog">
        <ReminderForm
          v-if="editing !== null"
          :reminder="editing === 'new' ? undefined : editing"
          @close="editing = null"
        />
      </div>
    </Modal>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.reminder-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}
.list {
  align-self: stretch;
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
  color: var(--color-text);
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
// The modal is teleported out of the phone layout, so colour is set here.
// It doesn't scroll by itself: the height leaves room for its padding.
.form-dialog {
  max-height: calc(100dvh - 5rem);
  overflow-y: auto;
  color: var(--color-text);
}
</style>
