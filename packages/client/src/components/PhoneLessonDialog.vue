<script setup lang="ts">
import { Field, FormDialog, GrowingText } from "@journal/ui-common";
import { ref } from "vue";

import type { Lesson } from "../api";
import { useAction } from "../composables/useAction";
import { useLessons } from "../composables/useLessons";
import { isGone } from "../errors";

// A lesson to edit, or none for a new one. Mounted only while open.
const props = defineProps<{ lesson?: Lesson }>();

const emit = defineEmits<{ close: [] }>();

const { createLesson, updateLesson, removeLesson } = useLessons();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same lesson.
const id = props.lesson?.id ?? crypto.randomUUID();
const text = ref(props.lesson?.text ?? "");

async function create() {
  await createLesson({ id, text: text.value.trim() });
}

async function edit(lesson: Lesson) {
  const next = text.value.trim();
  if (next === lesson.text) return;

  try {
    await updateLesson(id, { text: next });
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This lesson was deleted.", { cause: e });
  }
}

const saving = ref(false);

async function save() {
  const lesson = props.lesson;

  saving.value = true;
  const saved = await attemptOnce(id, () => (lesson ? edit(lesson) : create()));
  saving.value = false;
  if (saved) emit("close");
}

const deleting = ref(false);

async function remove() {
  deleting.value = true;
  const removed = await attemptOnce(id, () => removeLesson(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="lesson ? 'Edit lesson' : 'New lesson'"
    :saving="saving"
    :can-save="text.trim() !== ''"
    :error="error"
    :focus-first="!lesson"
    :deletes="lesson && { title: 'Delete this lesson?' }"
    :deleting="deleting"
    @delete="remove"
    @save="save"
    @close="emit('close')"
  >
    <Field label="Lesson">
      <GrowingText v-model="text" />
    </Field>
  </FormDialog>
</template>
