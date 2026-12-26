<script setup lang="ts">
import {
  Choice,
  Confirm,
  Field,
  FormDialog,
  Icon,
  IconButton,
  TextInput,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { DateTime } from "luxon";
import { nextTick, onMounted, ref, useTemplateRef, watch } from "vue";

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

// ============= Saving =============

function fields() {
  return {
    text: text.value.trim(),
    planned_date: choice.value === "none" ? null : date.value,
    description: blankToNull(description.value),
    location: blankToNull(location.value),
    checklist: filledItems(),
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

async function remove() {
  const removed = await attemptOnce(id, () => removeTask(id));
  if (removed) emit("close");
}

// A new todo starts in its box.
const textField = useTemplateRef("textField");
onMounted(() => {
  if (!props.task) textField.value?.querySelector("input")?.focus();
});
</script>

<template>
  <FormDialog
    :title="task ? 'Edit todo' : 'New todo'"
    :saving="saving"
    :can-save="text.trim() !== '' && (choice !== 'other' || date !== '')"
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="phone-todo-dialog">
      <div ref="textField">
        <TextInput v-model="text" aria-label="Todo" />
      </div>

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
              :aria-label="`Item ${index + 1}`"
              @keydown.enter.stop="addBelow($event, index)"
            />
            <button
              v-if="index < boxes.length - 1"
              type="button"
              class="cross"
              :aria-label="`Remove item ${index + 1}`"
              @click="boxes.splice(index, 1)"
            >
              &#215;
            </button>
          </div>
        </div>
      </Field>
    </div>
    <template v-if="task" #delete>
      <Confirm
        title="Delete this todo?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton variant="danger" aria-label="Delete" @click="remove">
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
.phone-todo-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

  .text-input {
    width: 100%;
    min-width: 0;
    min-height: r.$touch-target;
    box-sizing: border-box;
    font-size: 16px;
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
.cross {
  @include p.link;
  justify-content: center;
  font-size: 1.25rem;
}
</style>
