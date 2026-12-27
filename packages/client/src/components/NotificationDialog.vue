<script setup lang="ts">
import {
  Choice,
  Field,
  FormDialog,
  Icon,
  ListRow,
  Switch,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { Calendar } from "lucide-vue-next";
import { computed, ref } from "vue";

import { blockTime } from "../blockTime";
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import {
  ALL_DAYS,
  isTime,
  type JournalNotification,
  MAX_NAME_LENGTH,
  nameForTime,
  notifiedHabits,
} from "../notifications";

const MINUTE_CHOICES = [
  { value: undefined, label: "None" },
  ...[15, 30, 45, 60, 90].map((value) => ({ value, label: String(value) })),
];

// Mounted only while open, so the drafts start from the notification each time.
// Without a notification it adds one.
const props = defineProps<{ notification?: JournalNotification }>();

const emit = defineEmits<{ close: [] }>();

// Made once, so a create sent again is the same notification.
const newId = crypto.randomUUID();

const { createNotification, updateNotification, removeNotification } =
  useNotifications();
const { habits } = useHabits();
const { error, attempt, attemptOnce } = useAction();

const name = ref(props.notification?.name ?? "");
const time = ref(props.notification?.time ?? "");
const minutes = ref(props.notification?.minutes ?? undefined);
const days = ref(props.notification?.days ?? ALL_DAYS);
const todos = ref(props.notification?.todos ?? false);

// What a name left blank is saved as, shown grey in its box.
const timeName = computed(() => nameForTime(time.value));
const trimmed = computed(() => {
  const typed = name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
  return typed === "" ? timeName.value : typed;
});
const habitNames = computed(() => {
  if (props.notification === undefined) return [];

  const held = notifiedHabits(props.notification, habits.value);
  return held.map((habit) => habit.text);
});
const canSave = computed(() => isTime(time.value) && days.value.length > 0);

// ============= Calendar =============

const eventTimes = computed(() => {
  const length = minutes.value;
  if (length === undefined || !canSave.value) return null;

  return { time: time.value, minutes: length, days: days.value };
});

// Saved too, so the event matches what's kept. Not opened: the dialog stays.
async function addToCalendar() {
  const times = eventTimes.value;
  if (times === null) return;

  const opened = await attempt(() => blockTime(trimmed.value, times));
  if (opened) save();
}

// ============= Saving =============

const saving = ref(false);

async function save() {
  const fields = {
    time: time.value,
    days: days.value,
    name: trimmed.value,
    minutes: minutes.value ?? null,
    todos: todos.value,
  };
  const id = props.notification?.id;

  saving.value = true;
  const saved = await attemptOnce("save", () =>
    id === undefined
      ? createNotification(newId, {
          ...fields,
          notifies: true,
          habitIds: [],
        })
      : updateNotification(id, fields),
  );
  saving.value = false;
  if (saved) emit("close");
}

const deleting = ref(false);

async function remove(id: string) {
  deleting.value = true;
  const removed = await attemptOnce("delete", () => removeNotification(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="notification ? 'Edit notification' : 'New notification'"
    :saving="saving"
    :can-save="canSave"
    :error="error"
    :focus-first="!notification"
    :deletes="
      notification && {
        title: 'Delete this notification?',
        message:
          habitNames.length > 0
            ? `No longer reminds you of: ${habitNames.join(', ')}`
            : '',
      }
    "
    :deleting="deleting"
    @delete="notification && remove(notification.id)"
    @save="save"
    @close="emit('close')"
  >
    <Field label="Name">
      <TextInput
        v-model="name"
        :maxlength="MAX_NAME_LENGTH"
        :placeholder="timeName"
      />
    </Field>
    <Field label="Time">
      <TextInput v-model="time" type="time" />
    </Field>
    <Field label="Time to block, in minutes" group>
      <Choice v-model="minutes" :options="MINUTE_CHOICES" label="Minutes" />
      <button
        v-if="eventTimes !== null"
        type="button"
        class="calendar"
        @click="addToCalendar"
      >
        <Icon :icon="Calendar" :size="18" />
        Save and add to calendar
      </button>
    </Field>
    <Field label="Days" group>
      <WeekdayPicker v-model="days" aria-label="Days" />
    </Field>
    <ListRow>
      Today's todos
      <template #end>
        <Switch
          :checked="todos"
          label="Today's todos"
          @change="todos = $event"
        />
      </template>
    </ListRow>
    <p v-if="habitNames.length > 0" class="habits">
      Habits: {{ habitNames.join(", ") }}
    </p>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.calendar {
  @include p.link;
  align-self: flex-start;
  gap: 0.25rem;
}
.habits {
  @include p.note;
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
