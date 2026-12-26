<script setup lang="ts">
import {
  Button,
  Chip,
  Confirm,
  FormDialog,
  TextInput,
} from "@journal/ui-common";
import { computed, ref } from "vue";

import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { formatIsoWeekday, WEEKDAYS_SHOWN } from "../dates";
import {
  ALL_DAYS,
  isTime,
  type JournalNotification,
  MAX_WORDS_LENGTH,
} from "../notifications";
import { sortHabits } from "../sort";

// Mounted only while open, so the drafts start from the notification each time.
// Without a notification it adds one.
const props = defineProps<{ notification?: JournalNotification }>();

const emit = defineEmits<{ close: [] }>();

const { saveNotification, removeNotification } = useNotifications();
const { habits } = useHabits();

const time = ref(props.notification?.time ?? "");
const days = ref(props.notification?.days ?? ALL_DAYS);
const words = ref(props.notification?.words ?? "");
const todos = ref(props.notification?.todos ?? false);
// Stopped habits' ids stay in it, with no box to untick them.
const habitIds = ref(props.notification?.habitIds ?? []);

const choices = computed(() =>
  sortHabits(habits.value.filter((h) => h.active)),
);
const trimmed = computed(() =>
  words.value.trim().slice(0, MAX_WORDS_LENGTH).trim(),
);
const hasHabit = computed(() =>
  habits.value.some((h) => habitIds.value.includes(h.id)),
);
const listsChosen = computed(
  () => todos.value || choices.value.some((h) => habitIds.value.includes(h.id)),
);
const canSave = computed(
  () =>
    isTime(time.value) &&
    days.value.length > 0 &&
    (trimmed.value !== "" || todos.value || hasHabit.value),
);

function toggleDay(day: number) {
  days.value = days.value.includes(day)
    ? days.value.filter((d) => d !== day)
    : [...days.value, day];
}

function save() {
  saveNotification({
    id: props.notification?.id,
    time: time.value,
    days: days.value,
    on: props.notification?.on ?? true,
    words: trimmed.value,
    todos: todos.value,
    habitIds: habitIds.value,
  });
  emit("close");
}

function remove(id: number) {
  removeNotification(id);
  emit("close");
}
</script>

<template>
  <FormDialog
    :title="notification ? 'Edit notification' : 'New notification'"
    :saving="false"
    :can-save="canSave"
    :error="null"
    @save="save"
    @close="emit('close')"
  >
    <div class="notification-dialog">
      <TextInput v-model="time" type="time" aria-label="Time" />
      <div class="days" role="group" aria-label="Days">
        <Chip
          v-for="day in WEEKDAYS_SHOWN"
          :key="day"
          :active="days.includes(day)"
          :aria-pressed="days.includes(day)"
          @click="toggleDay(day)"
        >
          {{ formatIsoWeekday(day) }}
        </Chip>
      </div>
      <TextInput
        v-model="words"
        :maxlength="MAX_WORDS_LENGTH"
        placeholder="Words (optional)"
        aria-label="Words"
      />
      <label class="choice">
        <input v-model="todos" type="checkbox" />
        Today's todos
      </label>
      <label v-for="habit in choices" :key="habit.id" class="choice">
        <input v-model="habitIds" type="checkbox" :value="habit.id" />
        {{ habit.text }}
      </label>
      <span class="hint">Shows on your lock screen</span>
      <span v-if="listsChosen" class="hint">
        Stops while the journal is locked, or after 14 days without opening it
      </span>
    </div>
    <template v-if="notification" #delete>
      <Confirm
        title="Delete this notification?"
        confirm-label="Delete"
        variant="danger"
      >
        <Button variant="danger" @click="remove(notification.id)"
          >Delete</Button
        >
      </Confirm>
    </template>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.notification-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.notification-dialog .text-input {
  min-height: r.$touch-target;
  font-size: 16px;
}
.days {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.25rem;

  .chip {
    justify-content: center;
    min-height: r.$touch-target;
    padding: 0;
    font-size: 0.875rem;
  }
}
.choice {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: r.$touch-target;
  overflow-wrap: anywhere;

  input {
    flex-shrink: 0;
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--color-accent);
  }
}
.hint {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
