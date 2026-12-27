<script setup lang="ts">
import {
  Alert,
  Field,
  FormDialog,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import { useAction } from "../composables/useAction";
import { useNotifications } from "../composables/useNotifications";
import { endAfter, lengthBetween, movedEnd } from "../notificationEnd";
import {
  ALL_DAYS,
  isTime,
  type JournalNotification,
  MAX_NAME_LENGTH,
  nameForTime,
} from "../notifications";

// Mounted only while open, so the drafts start from the notification each time.
// Without a notification it adds one.
const props = defineProps<{ notification?: JournalNotification }>();

const emit = defineEmits<{ close: []; added: [id: string] }>();

// Made once, so a create sent again is the same notification.
const newId = crypto.randomUUID();

const { createNotification, updateNotification } = useNotifications();
const { error, attemptOnce } = useAction();

const name = ref(props.notification?.name ?? "");
const time = ref(props.notification?.time ?? "");
const end = ref(
  props.notification
    ? endAfter(props.notification.time, props.notification.minutes)
    : "",
);
const days = ref(props.notification?.days ?? ALL_DAYS);

// The last whole start, as a box being retyped reads "".
let start = time.value;
watch(time, (next) => {
  if (!isTime(next)) return;

  if (start !== "") end.value = movedEnd(end.value, start, next);
  start = next;
});

// What a name left blank is saved as, shown grey in its box.
const timeName = computed(() => nameForTime(time.value));
const trimmed = computed(() => {
  const typed = name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
  return typed === "" ? timeName.value : typed;
});
const isEndAtStart = computed(
  () => isTime(time.value) && end.value === time.value,
);
const canSave = computed(
  () => isTime(time.value) && !isEndAtStart.value && days.value.length > 0,
);

const saving = ref(false);

// A dialog closed meanwhile emits nothing, so nobody is moved.
async function save() {
  const fields = {
    time: time.value,
    days: days.value,
    name: trimmed.value,
    minutes: lengthBetween(time.value, end.value),
  };
  const id = props.notification?.id;

  saving.value = true;
  const saved = await attemptOnce("save", () =>
    id === undefined
      ? createNotification(newId, {
          ...fields,
          todos: false,
          notifies: true,
          habitIds: [],
        })
      : updateNotification(id, fields),
  );
  saving.value = false;
  if (!saved) return;

  if (id === undefined) emit("added", newId);
  else emit("close");
}
</script>

<template>
  <FormDialog
    :title="notification ? 'Edit notification' : 'New notification'"
    :saving="saving"
    :can-save="canSave"
    :error="error"
    :focus-first="!notification"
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
    <Field label="Start">
      <TextInput v-model="time" type="time" />
    </Field>
    <Field label="End, to block time">
      <TextInput v-model="end" type="time" />
      <Alert v-if="isEndAtStart">The end can't be the same as the start</Alert>
    </Field>
    <Field label="Days" group>
      <WeekdayPicker v-model="days" aria-label="Days" />
    </Field>
  </FormDialog>
</template>
