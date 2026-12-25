<script setup lang="ts">
import { Button, Confirm, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed, ref, useTemplateRef } from "vue";
import { useRoute } from "vue-router";

import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneNotSaved from "../components/PhoneNotSaved.vue";
import PhoneSetBox from "../components/PhoneSetBox.vue";
import PhoneSetDays from "../components/PhoneSetDays.vue";
import PhoneSetQuestion from "../components/PhoneSetQuestion.vue";
import { useAction } from "../composables/useAction";
import { onAppReturn } from "../composables/useAppReturn";
import { usePhoneBack } from "../composables/usePhoneBack";
import { setNameDrafts, usePromptBank } from "../composables/usePromptBank";
import { oneLine } from "../setBox";

// One set's editor: its name, its questions and a box for the next one.
const route = useRoute();
const back = usePhoneBack();
const {
  bank,
  loaded,
  error,
  loadPromptBank,
  newQuestionsOf,
  addQuestion,
  sendWaiting,
  dropFailedQuestion,
  removeSet,
} = usePromptBank();

loadPromptBank();
onAppReturn(loadPromptBank);

const setId = String(route.params.id);
const set = computed(() => bank.value.find((s) => s.id === setId));

// ============= New questions =============

const added = newQuestionsOf(setId);
const field = useTemplateRef("field");

function onInput(event: Event) {
  added.text = oneLine((event.target as HTMLTextAreaElement).value);
}

// The cursor stays, for the next one.
function add() {
  field.value?.focus();
  return addQuestion(setId);
}

// ============= Delete =============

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
      <PhoneSetBox
        :id="setId"
        :drafts="setNameDrafts"
        :stored="set.name"
        label="Set name"
        heading
      />
      <PhoneSetDays :set="set" />
      <p class="note">
        Days where you've started this set keep the old wording, and don't get
        new questions
      </p>
      <PhoneSetQuestion
        v-for="(prompt, index) in set.prompts"
        :key="prompt.id"
        :question="prompt"
        :number="index + 1"
      />
      <div v-for="(question, index) in added.waiting" :key="question.key">
        <div class="line">
          <p class="waiting" :class="{ failed: question.failed }">
            {{ question.text }}
          </p>
          <IconButton
            v-if="question.failed"
            class="bin"
            variant="danger"
            :aria-label="`Delete question ${set.prompts.length + index + 1}`"
            @click="dropFailedQuestion(setId)"
          >
            <Icon :icon="Trash2" :size="18" />
          </IconButton>
        </div>
        <PhoneNotSaved v-if="question.failed" @retry="sendWaiting(setId)" />
      </div>
      <div class="line">
        <textarea
          ref="field"
          class="box"
          rows="1"
          enterkeyhint="enter"
          :value="added.text"
          aria-label="New question"
          placeholder="New question"
          @input="onInput"
          @keydown.enter.prevent="add"
        />
        <!-- A press that doesn't take the cursor from the box. -->
        <Button variant="accent" class="add" @mousedown.prevent @click="add">
          Add
        </Button>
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
.line {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}
.box {
  @include p.box;
  flex: 1;
}
.waiting {
  @include p.box;
  flex: 1;
  margin: 0;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;

  &.failed {
    color: var(--color-text);
  }
}
// Level with a box of one line.
.bin {
  margin-top: 0.125rem;
}
.add {
  flex-shrink: 0;
  min-height: 48px;
}
.delete {
  align-self: center;
  min-height: r.$touch-target;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
