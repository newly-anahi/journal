<script setup lang="ts">
import {
  Confirm,
  FormDialog,
  GrowingText,
  Icon,
  IconButton,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed, ref } from "vue";

import type { Prompt } from "../api";
import { useAction } from "../composables/useAction";
import { usePromptBank } from "../composables/usePromptBank";
import { isGone } from "../errors";
import { oneLine } from "../setBox";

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

async function remove() {
  const removed = await attemptOnce(id, () => removeQuestion(id));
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
    @save="save"
    @close="emit('close')"
  >
    <GrowingText
      :model-value="text"
      enterkeyhint="done"
      placeholder="Question"
      aria-label="Question"
      @update:model-value="text = oneLine($event)"
      @keydown.enter="onEnter"
    />
    <template v-if="question" #delete>
      <Confirm
        title="Delete this question?"
        message="Days where you've started this set keep it"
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
