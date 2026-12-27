<script setup lang="ts">
import {
  Button,
  Chip,
  Choice,
  Field,
  FormDialog,
  TextInput,
} from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import type { Habit } from "../api";
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { sortByTime } from "../notifications";
import { reminderAvailable } from "../shell";
import PhoneHabitWeeks from "./PhoneHabitWeeks.vue";

const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7].map((days) => ({
  value: days,
  label: String(days),
}));

// Mounted only while open, so the drafts start from the habit each time.
// Without a habit it adds one.
const props = defineProps<{
  habit?: Habit;
  showWeeks?: boolean;
}>();

const emit = defineEmits<{ close: [] }>();

// Made once, so a create sent again is the same habit.
const newId = crypto.randomUUID();

const { createHabit, updateHabit, removeHabit } = useHabits();
const { error, attemptOnce } = useAction();

const name = ref(props.habit?.text ?? "");
const minimum = ref(props.habit?.minimum ?? "");
const timesPerWeek = ref(props.habit?.times_per_week ?? 7);

// ============= Notifications =============

const {
  notifications,
  loaded,
  setHabitNotifications,
  removeHabitFromNotifications,
} = useNotifications();

// A stopped habit never notifies.
const canNotify = reminderAvailable && props.habit?.active !== false;
const choices = computed(() => sortByTime(notifications.value));
const chosen = ref<string[]>([]);
// Picked once the list is in: saved before that, it would empty the habit's.
watch(
  loaded,
  (isLoaded) => {
    const id = props.habit?.id;
    if (!isLoaded || id === undefined) return;

    chosen.value = notifications.value
      .filter((n) => n.habitIds.includes(id))
      .map((n) => n.id);
  },
  { immediate: true },
);

function toggle(id: string) {
  chosen.value = chosen.value.includes(id)
    ? chosen.value.filter((c) => c !== id)
    : [...chosen.value, id];
}

// ============= Saving =============

const saving = ref(false);

// `active` stops or starts it, saving what's typed too.
async function save(active?: boolean) {
  const text = name.value.trim();

  const smallest = minimum.value.trim();
  const body = {
    text,
    minimum: smallest === "" ? null : smallest,
    times_per_week: timesPerWeek.value,
  };
  const id = props.habit?.id;
  // A new habit has one only once it's saved.
  let savedId = id;

  saving.value = true;
  const saved = await attemptOnce(id ?? "new", async () => {
    if (id === undefined)
      savedId = (await createHabit({ id: newId, ...body })).id;
    else await updateHabit(id, { ...body, active });

    if (!canNotify || !loaded.value) return;

    // One deleted since it was picked would refuse the whole save.
    const listed = new Set(notifications.value.map((n) => n.id));
    const picked = chosen.value.filter((c) => listed.has(c));
    await setHabitNotifications(savedId!, picked);
  });
  saving.value = false;
  if (saved) emit("close");
}

const deleting = ref(false);

async function remove(id: string) {
  deleting.value = true;
  const removed = await attemptOnce(id, () => removeHabit(id));
  deleting.value = false;
  if (!removed) return;

  removeHabitFromNotifications(id);
  emit("close");
}
</script>

<template>
  <FormDialog
    :title="habit ? 'Edit habit' : 'New habit'"
    :saving="saving"
    :can-save="name.trim() !== ''"
    :error="error"
    :focus-first="!habit"
    :deletes="
      habit && {
        title: 'Delete this habit?',
        message: habit.active
          ? 'Its history is deleted too. Stop it instead to keep it.'
          : 'Its history is deleted too.',
      }
    "
    :deleting="deleting"
    @delete="habit && remove(habit.id)"
    @save="save()"
    @close="emit('close')"
  >
    <Field label="Habit">
      <TextInput v-model="name" />
    </Field>
    <Field label="Smallest version that counts">
      <TextInput v-model="minimum" />
    </Field>
    <Field label="Days a week" group>
      <Choice
        v-model="timesPerWeek"
        :options="DAY_CHOICES"
        label="Days a week"
      />
    </Field>
    <Field v-if="canNotify && loaded" label="Notifications" group>
      <p v-if="choices.length === 0" class="none">Make one in Settings first</p>
      <div v-else class="pills">
        <Chip
          v-for="notification in choices"
          :key="notification.id"
          :active="chosen.includes(notification.id)"
          :aria-pressed="chosen.includes(notification.id)"
          @click="toggle(notification.id)"
        >
          {{ notification.name }} {{ notification.time
          }}{{ notification.notifies ? "" : ", off" }}
        </Chip>
      </div>
    </Field>
    <PhoneHabitWeeks v-if="showWeeks && habit" :habit="habit" />
    <template v-if="habit" #action>
      <Button
        :disabled="saving || name.trim() === ''"
        @click="save(!habit.active)"
      >
        {{ habit.active ? "Stop" : "Start" }}
      </Button>
    </template>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
// A long name wraps inside its pill.
.pills .chip {
  flex-shrink: 1;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.none {
  @include p.note;
  margin: 0;
}
</style>
