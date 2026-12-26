<script setup lang="ts">
import { Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { ref } from "vue";

import type { Prompt } from "../api";
import { useAction } from "../composables/useAction";
import {
  questionTextDrafts,
  usePromptBank,
} from "../composables/usePromptBank";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneSetBox from "./PhoneSetBox.vue";

// One question of a set: its box and a bin.
const props = defineProps<{ question: Prompt; number: number }>();

const { removeQuestion } = usePromptBank();
const { error, attemptOnce } = useAction();

const removing = ref(false);

async function remove() {
  if (removing.value) return;

  const id = props.question.id;
  removing.value = true;
  await attemptOnce(id, () => removeQuestion(id));
  removing.value = false;
}
</script>

<template>
  <div class="phone-set-question">
    <PhoneSetBox
      :id="question.id"
      :drafts="questionTextDrafts"
      :stored="question.text"
      :label="`Question ${number}`"
    >
      <template #end>
        <Confirm
          title="Delete this question?"
          message="Days where you've started this set keep it"
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            :aria-label="`Delete question ${number}`"
            @click="remove"
          >
            <Icon :icon="Trash2" :size="18" />
          </IconButton>
        </Confirm>
      </template>
    </PhoneSetBox>
    <p v-if="removing" class="note" role="status">Deleting...</p>
    <PhoneNotSaved
      v-if="error !== null"
      message="Not deleted."
      @retry="remove"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.note {
  @include p.note;
  margin: 0;
}
</style>
