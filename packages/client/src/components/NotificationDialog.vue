<script setup lang="ts">
import {
  Chip,
  FormDialog,
  type FormRowSpec,
  FormRows,
  ListRow,
  Switch,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import {
  Bell,
  Clock,
  ListChecks,
  Repeat as RepeatIcon,
  SquareCheck,
} from "lucide-vue-next";
import { computed, ref } from "vue";

import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { type NewItem, useNewItem } from "../composables/useNewItem";
import { useNotifications } from "../composables/useNotifications";
import { formatTime, formatTimeRange, formatWeekdays } from "../dates";
import { isGone } from "../errors";
import { nextQuarterHour } from "../formValues";
import { endAfter, lengthBetween } from "../notificationEnd";
import {
  ALL_DAYS,
  isTime,
  type JournalNotification,
  MAX_NAME_LENGTH,
  nameForTime,
  notificationChanges,
  type NotificationFields,
  switchedHabitIds,
} from "../notifications";
import { sortHabits } from "../sort";
import NotificationProblems from "./NotificationProblems.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import TimeSpanFields from "./TimeSpanFields.vue";

const NEW_MINUTES = 60;

// Mounted only while open, so the drafts start from the notification each time.
// Without a notification it adds one.
const props = defineProps<{
  notification?: JournalNotification;
  /** A new one made in the calendar starts here, and shows there. */
  at?: string;
  /** A new one's end, else an hour after it starts. */
  end?: string;
  /** What a new one shares with the other kinds. */
  item?: NewItem;
}>();

const emit = defineEmits<{ close: [] }>();

// Made once, so a create sent again is the same notification.
const newId = crypto.randomUUID();

const { createNotification, updateNotification, removeNotification } =
  useNotifications();
const { error, attemptOnce } = useAction();

const stored = props.notification;

// ============= What it is =============

const minutesNow = (): number => {
  const { hour, minute } = DateTime.now();

  return hour * 60 + minute;
};
const startTime = stored?.time ?? props.at ?? nextQuarterHour(minutesNow());

const name = ref(stored?.name ?? "");
const time = ref(startTime);
const end = ref(
  props.end ?? endAfter(startTime, stored?.minutes ?? NEW_MINUTES),
);
const isInCalendar = ref(
  stored ? stored.minutes !== null : props.at !== undefined,
);
const days = ref(stored?.days ?? ALL_DAYS);
const notifies = ref(stored?.notifies ?? true);
const todos = ref(stored?.todos ?? false);
const habitIds = ref(stored?.habitIds ?? []);

// What a name left blank is saved as, shown grey in its box.
const timeName = computed(() => nameForTime(time.value));
const typedName = () => {
  // One left as it was isn't cut.
  if (name.value === stored?.name) return stored.name;

  const typed = name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
  return typed === "" ? timeName.value : typed;
};

function fields(): NotificationFields {
  return {
    name: typedName(),
    time: time.value,
    days: days.value,
    minutes: isInCalendar.value ? lengthBetween(time.value, end.value) : null,
    notifies: notifies.value,
    todos: todos.value,
    habitIds: [...habitIds.value].sort(),
  };
}

const initial = fields();
const isChanged = computed(
  () => Object.keys(notificationChanges(initial, fields())).length > 0,
);

const asks = useNewItem(props.item, "notification", isChanged, {
  name,
  time,
  end,
  isInCalendar,
  ringDays: days,
  notifies,
  todos,
  habitIds,
});

// ============= Habits =============

const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
const { error: habitsError, load } = useLoad();
if (!habitsLoaded.value) load(loadHabits);

const choices = computed(() =>
  sortHabits(habits.value.filter((h) => h.active)),
);
const held = computed(() =>
  choices.value.filter((h) => habitIds.value.includes(h.id)),
);

function toggle(habitId: string) {
  const isOn = !habitIds.value.includes(habitId);
  habitIds.value = switchedHabitIds(
    habitIds.value,
    habits.value,
    habitId,
    isOn,
  );
}

// ============= Rows =============

const timeProblem = computed(() => {
  if (!isTime(time.value)) return "Pick a start time";
  if (!isInCalendar.value) return undefined;
  if (!isTime(end.value)) return "Pick an end time";

  return end.value === time.value
    ? "The end can't be the same as the start"
    : undefined;
});
const daysProblem = computed(() =>
  days.value.length === 0 ? "Pick at least one day" : undefined,
);

const timeValue = computed(() => {
  if (!isTime(time.value)) return "";
  if (!isInCalendar.value || !isTime(end.value)) return formatTime(time.value);

  return formatTimeRange(time.value, end.value);
});

const rows = computed((): FormRowSpec[] => {
  const habitRow = {
    key: "habits",
    label: "Habits",
    icon: ListChecks,
    value: held.value.map((h) => h.text).join(", "),
  };

  return [
    {
      key: "time",
      label: "Time",
      icon: Clock,
      value: timeValue.value,
      problem: timeProblem.value,
      stays: true,
    },
    {
      key: "days",
      label: "Days",
      icon: RepeatIcon,
      value: days.value.length === 0 ? "" : formatWeekdays(days.value),
      problem: daysProblem.value,
      stays: true,
    },
    {
      key: "notify",
      label: "Notify",
      icon: Bell,
      value: "Notify",
      on: notifies.value,
    },
    ...(habitsLoaded.value ? [habitRow] : []),
    {
      key: "todos",
      label: "Today's todos",
      icon: SquareCheck,
      value: todos.value ? "Today's todos" : "",
      on: todos.value,
    },
  ];
});

function onAdd(key: string) {
  if (key === "todos") todos.value = true;
}

function onRemove(key: string) {
  if (key === "habits") habitIds.value = [];
}

function onSwitch(key: string, on: boolean) {
  if (key === "notify") notifies.value = on;
  if (key === "todos") todos.value = on;
}

// ============= Saving =============

const canSave = computed(
  () => timeProblem.value === undefined && daysProblem.value === undefined,
);

const saving = ref(false);

// One deleted since it was picked would refuse the whole save.
const existing = (ids: string[]) => {
  if (!habitsLoaded.value) return ids;

  return ids.filter((id) => habits.value.some((h) => h.id === id));
};

async function create() {
  const now = fields();
  await createNotification(newId, {
    ...now,
    habitIds: existing(now.habitIds),
  });
}

async function update(id: string) {
  const changed = notificationChanges(initial, fields());
  if (Object.keys(changed).length === 0) return;
  if (changed.habitIds) changed.habitIds = existing(changed.habitIds);

  try {
    await updateNotification(id, changed);
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This notification was deleted.", { cause: e });
  }
}

// A dialog closed meanwhile emits nothing.
async function save() {
  saving.value = true;
  const saved = await attemptOnce("save", () =>
    stored === undefined ? create() : update(stored.id),
  );
  saving.value = false;
  if (saved) emit("close");
}

// ============= Deleting =============

const deleting = ref(false);

const deleteMessage = computed(() => {
  const names = choices.value
    .filter((h) => stored?.habitIds.includes(h.id))
    .map((h) => h.text);

  return names.length > 0
    ? `No longer reminds you of: ${names.join(", ")}`
    : undefined;
});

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
    :deleting="deleting"
    :deletes="
      notification && {
        title: 'Delete this notification?',
        message: deleteMessage,
      }
    "
    :can-save="canSave"
    :changed="asks"
    :error="error"
    :focus-first="!notification"
    @save="save"
    @delete="notification && remove(notification.id)"
    @close="emit('close')"
  >
    <slot name="kind" />

    <TextInput
      v-model="name"
      :maxlength="MAX_NAME_LENGTH"
      :placeholder="timeName"
      aria-label="Notification"
    />

    <FormRows
      :cards="[rows]"
      @add="onAdd"
      @remove="onRemove"
      @switch="onSwitch"
    >
      <template #time>
        <TimeSpanFields
          v-model:time="time"
          v-model:end="end"
          :start-only="!isInCalendar"
        />
        <ListRow>
          Show in calendar
          <template #end>
            <Switch
              :checked="isInCalendar"
              label="Show in calendar"
              @change="isInCalendar = $event"
            />
          </template>
        </ListRow>
      </template>

      <template #days>
        <WeekdayPicker v-model="days" aria-label="Days" />
      </template>

      <template #habits>
        <p v-if="choices.length === 0" class="note">
          Add a habit first, in Lists
        </p>
        <div v-else class="pills">
          <Chip
            v-for="habit in choices"
            :key="habit.id"
            :active="habitIds.includes(habit.id)"
            :aria-pressed="habitIds.includes(habit.id)"
            @click="toggle(habit.id)"
          >
            {{ habit.text }}
          </Chip>
        </div>
      </template>
    </FormRows>

    <PhoneLoadFailure
      v-if="!habitsLoaded && habitsError !== null"
      :message="`Habits didn't load: ${habitsError}`"
      :retry="() => load(loadHabits)"
    />
    <div v-if="notifies" class="problems">
      <NotificationProblems />
    </div>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.pills {
  @include p.pills;
}
.note {
  @include p.note;
  margin: 0;
}
// No box of its own, so no gap while nothing is wrong.
.problems {
  display: contents;
}
</style>
