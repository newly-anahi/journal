<script setup lang="ts">
import {
  Choice,
  Field,
  FormDialog,
  Icon,
  IconButton,
  TextInput,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";

import type { Task, UpdateTaskBody } from "../api";
import { type ChecklistItem, serializeChecklist } from "../checklist";
import { useAction } from "../composables/useAction";
import { blankToNull, taskChanges, useTasks } from "../composables/useTasks";
import { isGone } from "../errors";
import PhoneDetailsFields from "./PhoneDetailsFields.vue";
import PhoneTick from "./PhoneTick.vue";

type DayChoice = "today" | "tomorrow" | "other" | "none";

const DAY_CHOICES: { value: DayChoice; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "other", label: "Pick a day" },
  { value: "none", label: "No date" },
];

// A todo to edit, or none and the day a new one starts on.
// Mounted only while open.
const props = defineProps<{ task?: Task; day?: string }>();

const emit = defineEmits<{ close: []; added: [task: Task] }>();

const { createTask, latestTask, saveTask, removeTask } = useTasks();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same todo.
const id = props.task?.id ?? crypto.randomUUID();
const start = props.task === undefined ? undefined : latestTask(props.task);

const dayFromNow = (days: number): string => {
  return DateTime.now().plus({ days }).toISODate();
};

const choiceOf = (day: string | null): DayChoice => {
  if (day === null) return "none";
  if (day === dayFromNow(0)) return "today";

  return day === dayFromNow(1) ? "tomorrow" : "other";
};

const startDay =
  start === undefined ? (props.day ?? dayFromNow(0)) : start.planned_date;

const text = ref(start?.text ?? "");
const description = ref(start?.description ?? "");
const location = ref(start?.location ?? "");

// ============= Checklist =============

type ItemBox = ChecklistItem & { key: number };

let lastKey = 0;
const boxOf = (item: ChecklistItem): ItemBox => {
  return { ...item, key: ++lastKey };
};
const emptyBox = (): ItemBox => {
  return boxOf({ text: "", done: false });
};

const boxes = ref((start?.checklist ?? []).map(boxOf));
const itemList = useTemplateRef("itemList");

// An empty box always waits at the end.
watch(
  () => boxes.value.at(-1)?.text,
  (last) => {
    if (last !== "") boxes.value.push(emptyBox());
  },
  { immediate: true },
);

async function addBelow(event: KeyboardEvent, index: number) {
  if (event.isComposing) return;
  event.preventDefault();

  const next = boxes.value.at(index + 1);
  // The waiting box has nothing to add below it.
  if (next === undefined && boxes.value[index]?.text === "") return;
  if (next?.text !== "") boxes.value.splice(index + 1, 0, emptyBox());

  await nextTick();
  const inputs = itemList.value?.querySelectorAll<HTMLInputElement>("input");
  inputs?.[index + 1]?.focus();
}

// Blank ones are left out.
function filledItems(): ChecklistItem[] {
  const items = boxes.value.map(({ text, done }) => ({
    text: text.trim(),
    done,
  }));
  return items.filter((item) => item.text !== "");
}

// ============= Day =============

const choice = ref(choiceOf(startDay));
// The date itself, so midnight can't change what gets saved. "" for none.
const date = ref(startDay ?? "");

function pick(next: DayChoice) {
  choice.value = next;

  if (next === "today") date.value = dayFromNow(0);
  else if (next === "tomorrow") date.value = dayFromNow(1);
  else date.value = "";
}

// ============= Repeat =============

type Repeat = NonNullable<Task["repeat"]>;
type UnitChoice = Repeat["unit"] | "never";
type CountFrom = "fixed" | "done";
type Moved = "one" | "later";

const UNIT_CHOICES: { value: UnitChoice; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];
const COUNT_FROM_CHOICES: { value: CountFrom; label: string }[] = [
  { value: "fixed", label: "On fixed days" },
  { value: "done", label: "After it's done" },
];
const MOVED_CHOICES: { value: Moved; label: string }[] = [
  { value: "one", label: "Move just this one" },
  { value: "later", label: "Move later ones too" },
];

// A done todo's repeat isn't changed here.
const isDone = start !== undefined && start.done_date !== null;
const startRepeat = start?.repeat ?? null;
const startOn = startRepeat?.on ?? null;

const unit = ref<UnitChoice>(startRepeat?.unit ?? "never");
const every = ref(String(startRepeat?.every ?? 1));
const countFrom = ref<CountFrom>(
  startRepeat !== null && startOn === null ? "done" : "fixed",
);
const moved = ref<Moved>("one");

const unitName = computed(() =>
  Number(every.value) === 1 ? unit.value : `${unit.value}s`,
);
const isEveryValid = computed(() => {
  const typed = every.value.trim();
  return /^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= 999;
});
const asksMoved = computed(
  () =>
    startOn !== null &&
    countFrom.value === "fixed" &&
    choice.value !== "none" &&
    date.value !== start?.planned_date,
);

// The fixed date to save, null to count from the day it's done.
function fixedOn(): string | null {
  if (choice.value === "none" || countFrom.value === "done") return null;
  if (startOn === null) return date.value;

  return asksMoved.value && moved.value === "later" ? date.value : startOn;
}

function repeatField(): Repeat | null {
  if (isDone) return startRepeat;
  if (unit.value === "never") return null;

  return { every: Number(every.value), unit: unit.value, on: fixedOn() };
}

// ============= Saving =============

const canSave = computed(() => {
  const hasDay = choice.value !== "other" || date.value !== "";
  const hasNumber = isDone || unit.value === "never" || isEveryValid.value;

  return text.value.trim() !== "" && hasDay && hasNumber;
});

// Deleting a done one doesn't stop the next.
const deleteMessage =
  startRepeat !== null && !isDone ? "It won't repeat again." : undefined;

function fields() {
  return {
    text: text.value.trim(),
    planned_date: choice.value === "none" ? null : date.value,
    description: blankToNull(description.value),
    location: blankToNull(location.value),
    checklist: filledItems(),
    repeat: repeatField(),
  };
}

const initial = fields();

function changes(): UpdateTaskBody {
  const now = fields();
  const changed: UpdateTaskBody = {};

  if (now.text !== initial.text) changed.text = now.text;
  if (now.planned_date !== initial.planned_date) {
    changed.planned_date = now.planned_date;
  }
  if (now.description !== initial.description) {
    changed.description = now.description;
  }
  if (now.location !== initial.location) changed.location = now.location;
  if (
    serializeChecklist(now.checklist) !== serializeChecklist(initial.checklist)
  ) {
    changed.checklist = now.checklist;
  }
  if (JSON.stringify(now.repeat) !== JSON.stringify(initial.repeat)) {
    changed.repeat = now.repeat;
  }

  return changed;
}

async function create() {
  const created = await createTask({ id, ...fields() });
  emit("added", created);
}

async function edit() {
  const changed = changes();
  const hasNothing = Object.keys(changed).length === 0;
  if (hasNothing && taskChanges.get(id) === undefined) return;

  try {
    await saveTask(id, changed);
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This todo was deleted.", { cause: e });
  }
}

const saving = ref(false);

async function save() {
  saving.value = true;
  const saved = await attemptOnce(id, props.task ? edit : create);
  saving.value = false;
  if (saved) emit("close");
}

const deleting = ref(false);

async function remove() {
  deleting.value = true;
  const removed = await attemptOnce(id, () => removeTask(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="task ? 'Edit todo' : 'New todo'"
    :saving="saving"
    :can-save="canSave"
    :error="error"
    :focus-first="!task"
    :deletes="task && { title: 'Delete this todo?', message: deleteMessage }"
    :deleting="deleting"
    @delete="remove"
    @save="save"
    @close="emit('close')"
  >
    <Field label="Todo">
      <TextInput v-model="text" />
    </Field>

    <Field label="Day" group>
      <Choice
        :model-value="choice"
        :options="DAY_CHOICES"
        label="Day"
        @update:model-value="pick"
      />
      <TextInput
        v-if="choice === 'other'"
        v-model="date"
        type="date"
        aria-label="Pick a day"
      />
    </Field>

    <Field v-if="!isDone" label="Repeat" group>
      <Choice v-model="unit" :options="UNIT_CHOICES" label="Repeat" />
      <template v-if="unit !== 'never'">
        <label class="every">
          Every
          <TextInput v-model="every" inputmode="numeric" />
          {{ unitName }}
        </label>
        <Choice
          v-if="choice !== 'none'"
          v-model="countFrom"
          :options="COUNT_FROM_CHOICES"
          label="Count from"
        />
        <Choice
          v-if="asksMoved"
          v-model="moved"
          :options="MOVED_CHOICES"
          label="Which ones move"
        />
      </template>
    </Field>

    <PhoneDetailsFields
      v-model:description="description"
      v-model:location="location"
    />

    <Field label="Checklist" group>
      <div ref="itemList" class="boxes">
        <div v-for="(box, index) in boxes" :key="box.key" class="box">
          <PhoneTick
            v-if="index < boxes.length - 1"
            :checked="box.done"
            :label="`Item ${index + 1} done`"
            @change="box.done = $event"
          />
          <span v-else class="no-tick" />
          <TextInput
            v-model="box.text"
            :placeholder="index < boxes.length - 1 ? '' : 'Item'"
            :aria-label="`Item ${index + 1}`"
            @keydown.enter.stop="addBelow($event, index)"
          />
          <IconButton
            v-if="index < boxes.length - 1"
            variant="danger"
            :aria-label="`Delete item ${index + 1}`"
            @click="boxes.splice(index, 1)"
          >
            <Icon :icon="Trash2" :size="18" />
          </IconButton>
        </div>
      </div>
    </Field>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.every {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;

  .text-input {
    width: 4rem;
  }
}
.boxes {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.box {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
// As wide as a tick between its margins.
.no-tick {
  flex-shrink: 0;
  width: calc(#{r.$touch-target} - 1.5rem);
}
</style>
