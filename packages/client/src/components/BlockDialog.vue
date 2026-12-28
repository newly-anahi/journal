<script setup lang="ts">
import {
  Choice,
  Field,
  FormDialog,
  ListRow,
  Switch,
  TextInput,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, ref } from "vue";

import type { Block, SaveBlockBody } from "../api";
import { useAction } from "../composables/useAction";
import { useBlocks } from "../composables/useBlocks";
import { useNotifications } from "../composables/useNotifications";
import { endAfter, lengthBetween } from "../notificationEnd";
import { isTime, MAX_NAME_LENGTH } from "../notifications";
import NotificationProblems from "./NotificationProblems.vue";
import TimeSpanFields from "./TimeSpanFields.vue";

// What a name left blank is saved as.
const BLANK_NAME = "Blocked";
const NEW_MINUTES = 60;

/** A block of one day, or a notification on that day's weekday. */
type Repeats = "once" | "weekly";

// Mounted only while open. A new one starts on `date` at `time`, for an hour.
const props = defineProps<{ block?: Block; date: string; time: string }>();

const emit = defineEmits<{ close: [] }>();

// Made once, so a save sent again is the same one.
const id = props.block?.id ?? crypto.randomUUID();

const { saveBlock, removeBlock } = useBlocks();
const { createNotification, askToRing } = useNotifications();
const { error, attemptOnce } = useAction();

const name = ref(props.block?.name ?? "");
const date = ref(props.date);
const time = ref(props.time);
const end = ref(endAfter(props.time, props.block?.minutes ?? NEW_MINUTES));
const repeats = ref<Repeats>("once");
const notifies = ref(props.block?.notifies ?? true);

// The date box's day, invalid while it's empty.
const day = computed(() =>
  DateTime.fromFormat(date.value, "yyyy-MM-dd", { zone: "utc" }),
);
const repeatChoices = computed((): { value: Repeats; label: string }[] => {
  const { isValid, weekdayLong } = day.value;
  const weekly = isValid ? `Every ${weekdayLong}` : "Every week";

  return [
    { value: "once", label: "Once" },
    { value: "weekly", label: weekly },
  ];
});
const trimmed = computed(() => {
  const typed = name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
  return typed === "" ? BLANK_NAME : typed;
});
const canSave = computed(
  () =>
    day.value.isValid &&
    isTime(time.value) &&
    isTime(end.value) &&
    end.value !== time.value,
);

const saving = ref(false);
const deleting = ref(false);

const save = (body: SaveBlockBody) => {
  if (repeats.value === "once") return saveBlock(id, body);

  const { name, time, minutes, notifies } = body;
  return createNotification(id, {
    name,
    time,
    minutes,
    notifies,
    days: [day.value.weekday!],
    todos: false,
    habitIds: [],
  });
};

// A dialog closed meanwhile emits nothing.
async function submit() {
  const body = {
    name: trimmed.value,
    block_date: date.value,
    time: time.value,
    minutes: lengthBetween(time.value, end.value)!,
    notifies: notifies.value,
  };
  const turnsOn = body.notifies && !props.block?.notifies;

  saving.value = true;
  const saved = await attemptOnce("save", () => save(body));
  saving.value = false;
  if (!saved) return;

  // Not awaited: Android's prompt would hold the dialog open.
  // A weekly one asks as its list takes it.
  if (turnsOn && repeats.value === "once") void askToRing();
  emit("close");
}

async function remove() {
  if (deleting.value) return;

  deleting.value = true;
  const removed = await attemptOnce("delete", () => removeBlock(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="block ? 'Edit blocked time' : 'Block time'"
    :saving="saving"
    :deleting="deleting"
    :deletes="block ? { title: 'Delete this blocked time?' } : undefined"
    :can-save="canSave"
    :error="error"
    :focus-first="!block"
    @save="submit"
    @delete="remove"
    @close="emit('close')"
  >
    <Field label="Name">
      <TextInput
        v-model="name"
        :maxlength="MAX_NAME_LENGTH"
        :placeholder="BLANK_NAME"
      />
    </Field>
    <Field label="Day">
      <TextInput v-model="date" type="date" />
    </Field>
    <TimeSpanFields v-model:time="time" v-model:end="end" end-label="End" />
    <Field v-if="!block" label="How often" group>
      <Choice v-model="repeats" :options="repeatChoices" label="How often" />
    </Field>
    <ListRow>
      Notify
      <template #end>
        <Switch
          :checked="notifies"
          label="Notify"
          @change="notifies = $event"
        />
      </template>
    </ListRow>
    <!-- A tap stops here: its buttons change nothing to discard. -->
    <div v-if="notifies" class="problems" @click.stop>
      <NotificationProblems />
    </div>
  </FormDialog>
</template>

<style scoped lang="scss">
// No box of its own, so no gap while nothing is wrong.
.problems {
  display: contents;
}
</style>
