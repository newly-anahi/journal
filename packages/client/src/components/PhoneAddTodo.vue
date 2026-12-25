<script setup lang="ts">
import { addOverlay, Button, TextInput } from "@journal/ui-common";
import { DateTime } from "luxon";
import { nextTick, onUnmounted, ref, useTemplateRef, watch } from "vue";

import { useTasks } from "../composables/useTasks";
import { dayTodos } from "../dayTodos";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// "Add a todo" on the screen of `date`, opening in place.
const props = defineProps<{ date: string }>();

const { tasks, createTask } = useTasks();

const open = ref(false);
// Kept while the box is closed.
const text = ref("");
const saving = ref(false);
// The day picked by an add that failed.
const failed = ref<{ plannedDate: string | null } | null>(null);
// The last one added isn't in this screen's list.
const elsewhere = ref(false);
const box = useTemplateRef("box");

let overlay: ReturnType<typeof addOverlay> | undefined;

function close() {
  open.value = false;
}

watch(open, async (isOpen) => {
  overlay?.remove();
  overlay = isOpen ? addOverlay(close) : undefined;
  elsewhere.value = false;
  if (!isOpen) return;

  await nextTick();
  box.value?.querySelector("input")?.focus();
});

onUnmounted(() => overlay?.remove());

async function add(plannedDate: string | null) {
  const sent = text.value.trim();
  if (sent === "" || saving.value) return;

  saving.value = true;
  failed.value = null;
  elsewhere.value = false;

  try {
    const created = await createTask(sent, plannedDate ?? undefined);
    // More may have been typed meanwhile.
    if (text.value.trim() === sent) text.value = "";

    const shown = dayTodos(tasks.value, props.date, props.date);
    elsewhere.value = !shown.some((row) => row.task.id === created.id);
  } catch {
    failed.value = { plannedDate };
  }
  saving.value = false;
}

function addToday() {
  return add(DateTime.now().toISODate());
}

function addTomorrow() {
  return add(DateTime.now().plus({ days: 1 }).toISODate());
}

function addTyped(value: string) {
  if (value !== "") add(value);
}
</script>

<template>
  <div ref="box" class="phone-add-todo">
    <button v-if="!open" type="button" class="opener" @click="open = true">
      <span class="plus" aria-hidden="true">+</span>
      <span>Add a todo</span>
    </button>
    <div v-else class="form" @keydown.esc="close">
      <TextInput v-model="text" aria-label="New todo" @keyup.enter="addToday" />
      <p class="label">Add it to</p>
      <div class="choices">
        <Button variant="accent" :disabled="saving" @click="addToday">
          Today
        </Button>
        <Button :disabled="saving" @click="addTomorrow">Tomorrow</Button>
        <Button :disabled="saving" @click="add(null)">No date</Button>
      </div>
      <label class="another">
        Another day
        <TextInput
          model-value=""
          type="date"
          :min="DateTime.now().toISODate()"
          :disabled="saving"
          @update:model-value="addTyped"
        />
      </label>
      <p v-if="elsewhere" class="label" role="status">
        Added. It's in All todos
      </p>
      <PhoneNotSaved v-if="failed" @retry="add(failed.plannedDate)" />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.opener {
  @include p.bare;
  @include p.row;
  color: var(--color-text-muted);
}
.plus {
  width: 22px;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
  text-align: center;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-block: 0.75rem;

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }

  .button {
    justify-content: center;
  }
}
.label {
  @include p.note;
  margin: 0;
}
.choices {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}
.another {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;

  .text-input {
    flex: 1;
  }
}
</style>
