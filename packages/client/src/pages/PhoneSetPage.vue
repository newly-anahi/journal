<script setup lang="ts">
import { Button, Confirm } from "@journal/ui-common";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneNotSaved from "../components/PhoneNotSaved.vue";
import PhoneQuestionDialog from "../components/PhoneQuestionDialog.vue";
import { useAction } from "../composables/useAction";
import { onAppReturn } from "../composables/useAppReturn";
import { usePhoneBack } from "../composables/usePhoneBack";
import {
  questionTextDrafts,
  usePromptBank,
} from "../composables/usePromptBank";

// One set's questions. A tap on one opens its dialog.
const route = useRoute();
const back = usePhoneBack();
const {
  bank,
  loaded,
  error,
  loadPromptBank,
  addQuestion,
  isUnsent,
  removeSet,
} = usePromptBank();

loadPromptBank();
onAppReturn(loadPromptBank);

const setId = String(route.params.id);
const set = computed(() => bank.value.find((s) => s.id === setId));

// The open dialog: without a question id it adds one.
const dialog = ref<{ questionId?: string } | null>(null);
const opened = computed(() =>
  set.value?.prompts.find((p) => p.id === dialog.value?.questionId),
);

const { error: removeError, attemptOnce } = useAction();

const removing = ref(false);

async function remove() {
  if (removing.value) return;

  removing.value = true;
  const removed = await attemptOnce(setId, () => removeSet(setId));
  removing.value = false;
  // The reader may have left already.
  if (removed && route.params.id === setId) back();
}
</script>

<template>
  <div class="phone-set">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`Questions didn't load: ${error}`"
      :retry="loadPromptBank"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <p v-else-if="!set" class="note">This set was deleted</p>
    <template v-else>
      <div class="card">
        <p v-if="set.prompts.length === 0" class="empty">No questions yet</p>
        <div v-for="prompt in set.prompts" :key="prompt.id">
          <button
            type="button"
            class="question"
            @click="dialog = { questionId: prompt.id }"
          >
            {{ questionTextDrafts.get(prompt.id) ?? prompt.text }}
          </button>
          <PhoneNotSaved
            v-if="questionTextDrafts.errorOf(prompt.id) !== null"
            @retry="questionTextDrafts.flush(prompt.id)"
          />
        </div>
        <div>
          <button type="button" class="add" @click="dialog = {}">
            Add a question
          </button>
          <PhoneNotSaved v-if="isUnsent(setId)" @retry="addQuestion(setId)" />
        </div>
      </div>

      <p v-if="removing" class="note" role="status">Deleting...</p>
      <PhoneNotSaved
        v-if="removeError !== null"
        message="Not deleted."
        @retry="remove"
      />
      <Confirm
        title="Delete this set?"
        message="Its answers and voice notes stay, under Questions"
        confirm-label="Delete"
        variant="danger"
      >
        <Button variant="danger" class="delete" @click="remove">
          Delete this set
        </Button>
      </Confirm>
    </template>

    <PhoneQuestionDialog
      v-if="dialog && (dialog.questionId === undefined || opened)"
      :key="dialog.questionId ?? 'new'"
      :set-id="setId"
      :question="opened"
      @close="dialog = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.phone-set {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 0.5rem 0.75rem 1.5rem;
  line-height: 1.4;
}
.card {
  @include p.card;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.question {
  @include p.bare;
  width: 100%;
  min-height: 48px;
  overflow-wrap: anywhere;
}
.add {
  @include p.link;
  width: 100%;
}
.delete {
  align-self: center;
  min-height: r.$touch-target;
}
.note {
  @include p.note;
  margin: 0;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
