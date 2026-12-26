<script setup lang="ts">
import {
  AddRow,
  Confirm,
  Icon,
  IconButton,
  ListRow,
  Section,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import type { Prompt } from "../api";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneNotSaved from "../components/PhoneNotSaved.vue";
import PhoneQuestionDialog from "../components/PhoneQuestionDialog.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneSetDays from "../components/PhoneSetDays.vue";
import PhoneSetDialog from "../components/PhoneSetDialog.vue";
import { useAction } from "../composables/useAction";
import { onAppReturn } from "../composables/useAppReturn";
import { usePhoneBack } from "../composables/usePhoneBack";
import { usePromptBank } from "../composables/usePromptBank";

// One set's editor: its name, its days and its questions.
const route = useRoute();
const back = usePhoneBack();
const { bank, loaded, error, loadPromptBank, removeSet } = usePromptBank();

loadPromptBank();
onAppReturn(loadPromptBank);

const setId = String(route.params.id);
const set = computed(() => bank.value.find((s) => s.id === setId));

// ============= Dialogs =============

// Whether the name's dialog is open.
const renaming = ref(false);
// Whether the dialog for a new question is open.
const adding = ref(false);
// The question as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Prompt | null>(null);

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
  <PhoneScreen class="phone-set">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`Questions didn't load: ${error}`"
      :retry="loadPromptBank"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <p v-else-if="!set" class="note">This set was deleted</p>
    <template v-else>
      <p v-if="removing" class="note" role="status">Deleting...</p>
      <PhoneNotSaved
        v-if="removeError !== null"
        message="Not deleted."
        @retry="remove"
      />
      <Section>
        <ListRow opens @open="renaming = true">
          <span class="name">{{ set.name }}</span>
        </ListRow>
      </Section>
      <Section>
        <PhoneSetDays :set="set" />
      </Section>
      <Section>
        <AddRow label="Add a question" @add="adding = true" />
        <ListRow
          v-for="prompt in set.prompts"
          :key="prompt.id"
          opens
          @open="opened = prompt"
        >
          {{ prompt.text }}
        </ListRow>
      </Section>

      <PhoneSetDialog v-if="renaming" :set="set" @close="renaming = false" />
      <PhoneQuestionDialog
        v-if="adding"
        :set-id="setId"
        @close="adding = false"
      />
      <PhoneQuestionDialog
        v-if="opened"
        :key="opened.id"
        :set-id="setId"
        :question="opened"
        @close="opened = null"
      />
      <Teleport defer to="#phone-bar-slot">
        <Confirm
          title="Delete this set?"
          message="Its answers and voice notes stay, under Other questions"
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            aria-label="Delete this set"
            @click="remove"
          >
            <Icon :icon="Trash2" :size="20" />
          </IconButton>
        </Confirm>
      </Teleport>
    </template>
  </PhoneScreen>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-set {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.name {
  font-family: var(--font-serif);
  font-size: 1.25rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.note {
  @include p.screen-note;
}
</style>
