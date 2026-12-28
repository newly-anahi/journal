<script setup lang="ts">
import {
  Field,
  FormDialog,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { computed, ref } from "vue";

import { useAction } from "../composables/useAction";
import { useNotifications } from "../composables/useNotifications";
import { endAfter, lengthBetween } from "../notificationEnd";
import {
  ALL_DAYS,
  isTime,
  type JournalNotification,
  MAX_NAME_LENGTH,
  nameForTime,
} from "../notifications";
import TimeSpanFields from "./TimeSpanFields.vue";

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

// What a name left blank is saved as, shown grey in its box.
const timeName = computed(() => nameForTime(time.value));
const trimmed = computed(() => {
  const typed = name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
  return typed === "" ? timeName.value : typed;
});
const canSave = computed(
  () => isTime(time.value) && end.value !== time.value && days.value.length > 0,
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
    <TimeSpanFields
      v-model:time="time"
      v-model:end="end"
      end-label="End, for the calendar"
    />
    <Field label="Days" group>
      <WeekdayPicker v-model="days" aria-label="Days" />
    </Field>
  </FormDialog>
</template>
