<script setup lang="ts">
import { Field, FormDialog, GrowingText } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Prompt } from "../api";
import { useAction } from "../composables/useAction";
import { usePromptBank } from "../composables/usePromptBank";
import { isGone } from "../errors";
import { oneLine } from "../oneLine";

// A set's question to edit, or none for a new one. Mounted only while open.
const props = defineProps<{ setId: string; question?: Prompt }>();

const emit = defineEmits<{ close: [] }>();

const { createQuestion, rewordQuestion, removeQuestion } = usePromptBank();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same question.
const id = props.question?.id ?? crypto.randomUUID();
const text = ref(props.question?.text ?? "");
const canSave = computed(() => text.value.trim() !== "");

async function create() {
  await createQuestion(id, props.setId, text.value.trim());
}

async function edit(question: Prompt) {
  const next = text.value.trim();
  if (next === question.text) return;

  try {
    await rewordQuestion(id, next);
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This question was deleted.", { cause: e });
  }
}

const saving = ref(false);

async function save() {
  const question = props.question;

  saving.value = true;
  const saved = await attemptOnce(id, () =>
    question ? edit(question) : create(),
  );
  saving.value = false;
  if (saved) emit("close");
}

// A question is one line, so Enter saves it.
function onEnter(e: KeyboardEvent) {
  if (e.isComposing) return;

  e.preventDefault();
  if (canSave.value && !saving.value) save();
}

const deleting = ref(false);

async function remove() {
  deleting.value = true;
  const removed = await attemptOnce(id, () => removeQuestion(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="question ? 'Edit question' : 'New question'"
    :saving="saving"
    :can-save="canSave"
    :error="error"
    :focus-first="!question"
    :deletes="
      question && {
        title: 'Delete this question?',
        message: 'Days where you\'ve started this set keep it',
      }
    "
    :deleting="deleting"
    @delete="remove"
    @save="save"
    @close="emit('close')"
  >
    <Field label="Question">
      <GrowingText
        :model-value="text"
        enterkeyhint="done"
        @update:model-value="text = oneLine($event)"
        @keydown.enter="onEnter"
      />
    </Field>
    <p v-if="!question" class="note">
      Shows on days where you haven't started this set
    </p>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.note {
  @include p.note;
  margin: 0;
}
</style>
