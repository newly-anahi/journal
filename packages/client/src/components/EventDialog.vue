<script setup lang="ts">
import {
  FormDialog,
  type FormRowSpec,
  FormRows,
  GrowingText,
  Icon,
  IconButton,
  PickBox,
  PickDialog,
  Switch,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import {
  Bell,
  Calendar,
  Clock,
  Repeat as RepeatIcon,
  Trash2,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";

import type { JournalEvent } from "../api";
import { useAction } from "../composables/useAction";
import { useEvents } from "../composables/useEvents";
import {
  type NewItem,
  type RepeatUnit,
  useNewItem,
} from "../composables/useNewItem";
import { useNotifications } from "../composables/useNotifications";
import { useToday } from "../composables/useToday";
import { formatHeaderDay } from "../dates";
import { isGone } from "../errors";
import { descriptionRow, locationRow } from "../formRowSpecs";
import { isCount, repeatWords, weeklyWords } from "../formValues";
import {
  firstDay,
  movedWeekdays,
  shiftDay,
  skipping,
  storedBody,
  toEventBody,
  untilBefore,
  weekdayOf,
} from "../journalEvents";
import { endAfter } from "../notificationEnd";
import { isTime, MAX_NAME_LENGTH } from "../notifications";
import MapLink from "./MapLink.vue";
import NotificationProblems from "./NotificationProblems.vue";
import NotifyFields from "./NotifyFields.vue";
import RepeatFields from "./RepeatFields.vue";
import TimeSpanFields from "./TimeSpanFields.vue";

const NEW_MINUTES = 60;

const UNIT_CHOICES: { value: RepeatUnit; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
  { value: "year", label: "Yearly" },
];
const DELETE_CHOICES = [
  { id: "one", label: "Just this one" },
  { id: "later", label: "This and later ones" },
  { id: "all", label: "All of them" },
];

// Mounted only while open. A new one starts on `day` at `at`, for an hour.
const props = defineProps<{
  event?: JournalEvent;
  /** The day of the one tapped. */
  on?: string;
  day: string;
  at: string;
  /** A new one's end, else an hour after `at`. */
  end?: string;
  /** A new one starts as all day. */
  startsAllDay?: boolean;
  /** What a new one shares with the other kinds. */
  item?: NewItem;
}>();

const emit = defineEmits<{ close: [] }>();

const { saveEvent, removeEvent } = useEvents();
const { askToRing } = useNotifications();
const { error, attemptOnce } = useAction();
const today = useToday();

// Made once, so a save sent again is the same one.
const id = props.event?.id ?? crypto.randomUUID();

// ============= What it is =============

const name = ref(props.event?.name ?? "");
const description = ref(props.event?.description ?? "");
const location = ref(props.event?.location ?? "");

// ============= When =============

const startTime = props.event?.time ?? props.at;

const allDay = ref(
  props.event === undefined
    ? (props.startsAllDay ?? false)
    : props.event.time === null,
);
const date = ref(props.event?.start_date ?? props.day);
const lastDate = ref(props.event?.end_date ?? date.value);
const time = ref(startTime);
const end = ref(
  props.end ?? endAfter(startTime, props.event?.minutes ?? NEW_MINUTES),
);

const isDate = (value: string) => {
  return DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).isValid;
};

const daysFrom = (from: string, to: string): number => {
  const span = DateTime.fromISO(to).diff(DateTime.fromISO(from), "days");

  return Math.round(span.days);
};

// ============= Repeat and ring =============

const unit = ref<RepeatUnit>(props.event?.repeat?.unit ?? "never");
const every = ref(String(props.event?.repeat?.every ?? 1));
const days = ref(props.event?.repeat?.days ?? [weekdayOf(date.value)]);
// Minutes before the start, null for none. One given a time starts at 0.
const before = ref(
  props.event && props.event.time !== null ? props.event.notify_minutes : 0,
);

const isRepeating = computed(() => unit.value !== "never");
const hasLastDay = computed(() => allDay.value && !isRepeating.value);
const dayLabel = computed(() => {
  if (isRepeating.value) return "From";

  return hasLastDay.value ? "First day" : "Day";
});

const dayWords = (day: string) => {
  return isDate(day) ? formatHeaderDay(day, today.value) : "";
};

const typedName = () => {
  // One left as it was isn't cut: a habit's can be longer.
  if (name.value === props.event?.name) return props.event.name;

  return name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
};

const eventBody = () => {
  const draft = {
    name: typedName(),
    description: description.value,
    location: location.value,
    date: date.value,
    lastDate: lastDate.value,
    allDay: allDay.value,
    time: time.value,
    end: end.value,
    unit: unit.value,
    every: every.value,
    days: days.value,
    before: before.value,
  };

  return toEventBody(draft, props.event);
};

const initial = JSON.stringify(eventBody());
const isChanged = computed(() => JSON.stringify(eventBody()) !== initial);

// A new one's weekly day is the one it starts on.
if (props.item) days.value = [weekdayOf(props.item.day)];

const asks = useNewItem(props.item, "event", isChanged, {
  name,
  day: date,
  isTimed: computed({
    get: () => !allDay.value,
    set: (isTimed: boolean) => (allDay.value = !isTimed),
  }),
  time,
  end,
  extraDays: computed({
    get: () =>
      isDate(date.value) && isDate(lastDate.value)
        ? daysFrom(date.value, lastDate.value)
        : Number.NaN,
    set: (extra: number) => (lastDate.value = shiftDay(date.value, extra)),
  }),
  location,
  description,
  before,
  unit,
  every,
  weekdays: days,
});

// The last day moves with the first, keeping the length.
let start = date.value;
watch(date, (next) => {
  if (!isDate(next)) return;

  if (isDate(lastDate.value)) {
    lastDate.value = shiftDay(lastDate.value, daysFrom(start, next));
  }
  const move = { from: start, to: next, stored: props.event?.repeat };
  days.value = movedWeekdays(days.value, move);
  start = next;
});

// ============= Rows =============

const dayProblem = computed(() =>
  isDate(date.value) ? undefined : "Pick a day",
);
// Of the times, or of the last day of an all-day one.
const timeProblem = computed(() => {
  if (hasLastDay.value) {
    if (!isDate(lastDate.value)) return "Pick a last day";
    if (lastDate.value < date.value) {
      return "The last day can't be before the first";
    }
  }
  if (allDay.value) return undefined;
  if (!isTime(time.value)) return "Pick a start time";
  if (!isTime(end.value)) return "Pick an end time";

  return end.value === time.value
    ? "The end can't be the same as the start"
    : undefined;
});

const repeatProblem = computed(() => {
  if (!isRepeating.value) return undefined;
  if (!isCount(every.value)) return "Every how many? From 1 to 999";
  if (unit.value === "week" && days.value.length === 0) {
    return "Pick at least one day";
  }
  if (!isDate(date.value)) return undefined;

  return firstDay(eventBody()) === null ? "That falls on no day" : undefined;
});

const repeatValue = computed(() => {
  if (unit.value === "never") return "";
  if (!isCount(every.value)) return "Repeats";

  const count = Number(every.value);
  return unit.value === "week"
    ? weeklyWords(count, days.value)
    : repeatWords(count, unit.value, false);
});

// A row that is its own control, always there.
const fixedRow = { value: "", stays: true, inPlace: true };

const whenRows = computed((): FormRowSpec[] => {
  const day = {
    ...fixedRow,
    key: "when",
    label: "Day",
    icon: Calendar,
    problem: dayProblem.value,
  };
  const times = {
    ...fixedRow,
    key: "time",
    label: "Time",
    icon: Clock,
    problem: timeProblem.value,
  };
  const notify = { ...fixedRow, key: "notify", label: "Notify", icon: Bell };
  // A repeating all-day one has no times and no last day.
  const hasTimes = !allDay.value || hasLastDay.value;

  return [
    day,
    ...(hasTimes ? [times] : []),
    ...(allDay.value ? [] : [notify]),
    {
      key: "repeat",
      label: "Repeat",
      icon: RepeatIcon,
      value: repeatValue.value,
      problem: repeatProblem.value,
    },
  ];
});

const aboutRows = computed(() => [
  locationRow(location.value),
  descriptionRow(description.value),
]);

function onRemove(key: string) {
  if (key === "repeat") unit.value = "never";
  if (key === "location") location.value = "";
  if (key === "description") description.value = "";
}

// ============= Saving =============

const canSave = computed(
  () =>
    name.value.trim() !== "" &&
    dayProblem.value === undefined &&
    timeProblem.value === undefined &&
    repeatProblem.value === undefined,
);

const saving = ref(false);
const deleting = ref(false);

// A dialog closed meanwhile emits nothing.
async function submit() {
  // One left as it was is not written.
  if (props.event && !isChanged.value) {
    emit("close");
    return;
  }

  const body = eventBody();
  const wasOn = (props.event?.notify_minutes ?? null) !== null;
  const turnsOn = body.notify_minutes !== null && !wasOn;

  saving.value = true;
  const saved = await attemptOnce("save", () => saveEvent(id, body));
  saving.value = false;
  if (!saved) return;

  // Not awaited: Android's prompt would hold the dialog open.
  if (turnsOn) void askToRing();
  emit("close");
}

// ============= Deleting =============

const isStoredRepeating =
  props.event !== undefined && props.event.repeat !== null;
const askingWhich = ref(false);

async function remove(deletion: () => Promise<unknown>) {
  if (deleting.value) return;

  deleting.value = true;
  const removed = await attemptOnce("delete", deletion);
  deleting.value = false;
  if (removed) emit("close");
}

// Says so when the event is gone already.
const saveStored = async (body: ReturnType<typeof storedBody>) => {
  try {
    await saveEvent(id, body);
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This event was deleted.", { cause: e });
  }
};

// What's left of a repeating one, null for nothing.
const without = (event: JournalEvent, choice: string) => {
  const on = props.on ?? event.start_date;
  if (choice === "one") return skipping(event, on);
  if (choice !== "later") return null;

  const until = untilBefore(event, on);
  return until === null ? null : { ...storedBody(event), until_date: until };
};

function removeChosen(choice: string) {
  askingWhich.value = false;
  const body = props.event ? without(props.event, choice) : null;
  if (body === null) return remove(() => removeEvent(id));

  return remove(() => saveStored(body));
}
</script>

<template>
  <FormDialog
    :title="event ? 'Edit event' : 'New event'"
    :saving="saving"
    :deleting="deleting"
    :deletes="
      event && !isStoredRepeating ? { title: 'Delete this event?' } : undefined
    "
    :can-save="canSave"
    :changed="asks"
    :error="error"
    :focus-first="!event"
    @save="submit"
    @delete="remove(() => removeEvent(id))"
    @close="emit('close')"
  >
    <template v-if="isStoredRepeating" #action>
      <IconButton
        variant="danger"
        aria-label="Delete"
        @click="askingWhich = true"
      >
        <Icon :icon="Trash2" :size="20" />
      </IconButton>
    </template>

    <slot name="kind" />

    <TextInput
      v-model="name"
      :maxlength="MAX_NAME_LENGTH"
      placeholder="What's happening?"
      aria-label="Event"
    />

    <FormRows :cards="[whenRows, aboutRows]" @remove="onRemove">
      <template #when>
        <div class="day-line">
          <PickBox
            v-model="date"
            type="date"
            :label="dayLabel"
            :words="dayWords(date)"
          />
          <span class="all-day">
            All day
            <Switch
              :checked="allDay"
              label="All day"
              @change="allDay = $event"
            />
          </span>
        </div>
      </template>

      <template #time>
        <TimeSpanFields v-if="!allDay" v-model:time="time" v-model:end="end" />
        <div v-else class="until">
          until
          <PickBox
            v-model="lastDate"
            type="date"
            label="Last day"
            :words="dayWords(lastDate)"
          />
        </div>
      </template>

      <template #notify>
        <NotifyFields
          v-model:before="before"
          :date="isRepeating ? '' : date"
          :time="time"
          :kept="event?.notify_minutes ?? null"
        />
      </template>

      <template #repeat>
        <p v-if="isStoredRepeating" class="note">
          A change here is for all of them, past days too.
        </p>
        <RepeatFields
          v-model:unit="unit"
          v-model:every="every"
          :options="UNIT_CHOICES"
        >
          <WeekdayPicker
            v-if="unit === 'week'"
            v-model="days"
            aria-label="Days"
          />
        </RepeatFields>
      </template>

      <template #location>
        <TextInput
          v-model="location"
          placeholder="Address, place or maps link"
          aria-label="Location"
        />
      </template>
      <template #location-under>
        <MapLink v-if="location.trim() !== ''" :location="location" />
      </template>

      <template #description>
        <GrowingText v-model="description" aria-label="Description" />
      </template>
    </FormRows>

    <!-- Shown with its row closed too: nothing rings until it's fixed. -->
    <div v-if="!allDay && before !== null" class="problems">
      <NotificationProblems />
    </div>
  </FormDialog>
  <PickDialog
    v-if="askingWhich"
    title="Delete which?"
    :options="DELETE_CHOICES"
    @pick="removeChosen"
    @close="askingWhich = false"
  />
</template>

<style scoped lang="scss">
@use "@journal/ui-common/mixins" as m;
@use "@journal/ui-common/responsive" as r;

.note {
  @include m.note;
  margin: 0;
}
.day-line,
.until,
.all-day {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.day-line {
  flex-wrap: wrap;
  justify-content: space-between;
}
// Under the row's value, past its icon.
.map-link {
  min-height: r.$touch-target;
  margin-left: 2rem;
}
// No box of its own, so no gap while nothing is wrong.
.problems {
  display: contents;
}
</style>
