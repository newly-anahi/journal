<script setup lang="ts">
import { Button, Confirm, TagChip, TextInput } from "@journal/ui-common";
import { computed, ref } from "vue";

import { useReminders } from "../composables/useReminders";
import { formatIsoWeekday } from "../dates";
import { ALL_DAYS, isTime, MAX_TEXT_LENGTH, type Reminder } from "../reminders";

// Mounted only while open, so the drafts start from the reminder each time.
// Without a reminder it adds one.
const props = defineProps<{ reminder?: Reminder }>();

const emit = defineEmits<{ close: [] }>();

const { saveReminder, removeReminder } = useReminders();

const time = ref(props.reminder?.time ?? "");
const text = ref(props.reminder?.text ?? "");
const days = ref(props.reminder?.days ?? ALL_DAYS);

const trimmed = computed(() =>
  text.value.trim().slice(0, MAX_TEXT_LENGTH).trim(),
);
const canSave = computed(
  () => trimmed.value !== "" && days.value.length > 0 && isTime(time.value),
);

function toggleDay(day: number) {
  days.value = days.value.includes(day)
    ? days.value.filter((d) => d !== day)
    : [...days.value, day];
}

function save() {
  if (!canSave.value) return;

  saveReminder({
    id: props.reminder?.id,
    time: time.value,
    text: trimmed.value,
    days: days.value,
    on: props.reminder?.on ?? true,
  });
  emit("close");
}

function remove(id: number) {
  removeReminder(id);
  emit("close");
}
</script>

<template>
  <div class="reminder-form">
    <TextInput v-model="time" type="time" aria-label="Reminder time" />
    <TextInput
      v-model="text"
      :maxlength="MAX_TEXT_LENGTH"
      placeholder="What to do"
      aria-label="Reminder text"
      @keyup.enter="save"
    />
    <span class="hint">The text shows on the lock screen.</span>
    <div class="days" role="group" aria-label="Days">
      <TagChip
        v-for="day in ALL_DAYS"
        :key="day"
        :active="days.includes(day)"
        :aria-pressed="days.includes(day)"
        @click="toggleDay(day)"
      >
        {{ formatIsoWeekday(day) }}
      </TagChip>
    </div>
    <div class="actions">
      <Confirm
        v-if="reminder"
        title="Delete this reminder?"
        confirm-label="Delete"
        variant="danger"
      >
        <Button class="delete" variant="danger" @click="remove(reminder.id)">
          Delete
        </Button>
      </Confirm>
      <Button @click="emit('close')">Cancel</Button>
      <Button variant="accent" :disabled="!canSave" @click="save">Save</Button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.reminder-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.reminder-form .text-input {
  min-height: r.$touch-target;
  font-size: 16px;
}
.hint {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.days {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.25rem;

  .tag-chip {
    justify-content: center;
    min-height: r.$touch-target;
    padding: 0;
    font-size: 0.875rem;
  }
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  .button {
    min-height: r.$touch-target;
  }

  .delete {
    margin-right: auto;
  }
}
</style>
