<script setup lang="ts">
import {
  Choice,
  Confirm,
  Field,
  FormDialog,
  Icon,
  IconButton,
  ListRow,
  Switch,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { Calendar, Trash2 } from "lucide-vue-next";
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

const { saveNotification, removeNotification } = useNotifications();
const { habits } = useHabits();
const { error, attempt } = useAction();

const name = ref(props.notification?.name ?? "");
const time = ref(props.notification?.time ?? "");
const minutes = ref(props.notification?.minutes ?? undefined);
const days = ref(props.notification?.days ?? ALL_DAYS);
const todos = ref(props.notification?.todos ?? false);

const trimmed = computed(() =>
  name.value.trim().slice(0, MAX_NAME_LENGTH).trim(),
);
const habitNames = computed(() => {
  if (props.notification === undefined) return [];

  const held = notifiedHabits(props.notification, habits.value);
  return held.map((habit) => habit.text);
});
const canSave = computed(
  () => trimmed.value !== "" && isTime(time.value) && days.value.length > 0,
);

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

function save() {
  saveNotification({
    id: props.notification?.id,
    time: time.value,
    days: days.value,
    on: props.notification?.on ?? true,
    name: trimmed.value,
    minutes: minutes.value ?? null,
    todos: todos.value,
    habitIds: props.notification?.habitIds ?? [],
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
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="notification-dialog">
      <Field label="Name">
        <TextInput
          v-model="name"
          :maxlength="MAX_NAME_LENGTH"
          placeholder="Morning"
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
    </div>
    <template v-if="notification" #delete>
      <Confirm
        title="Delete this notification?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton
          variant="danger"
          aria-label="Delete"
          @click="remove(notification.id)"
        >
          <Icon :icon="Trash2" :size="20" />
        </IconButton>
      </Confirm>
    </template>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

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
