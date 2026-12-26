<script setup lang="ts">
import {
  Confirm,
  FormDialog,
  GrowingText,
  Icon,
  IconButton,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { onMounted, ref, useTemplateRef } from "vue";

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

async function remove() {
  const removed = await attemptOnce(id, () => removeLesson(id));
  if (removed) emit("close");
}

// A new lesson starts in its box.
const box = useTemplateRef("box");
onMounted(() => {
  if (!props.lesson) box.value?.focus();
});
</script>

<template>
  <FormDialog
    :title="lesson ? 'Edit lesson' : 'New lesson'"
    :saving="saving"
    :can-save="text.trim() !== ''"
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="phone-lesson-dialog">
      <GrowingText
        ref="box"
        v-model="text"
        placeholder="Lesson"
        aria-label="Lesson"
      />
    </div>
    <template v-if="lesson" #delete>
      <Confirm
        title="Delete this lesson?"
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
