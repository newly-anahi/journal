<script setup lang="ts">
import {
  Confirm,
  GrowingText,
  Icon,
  IconButton,
  Section,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed, onMounted, useTemplateRef } from "vue";

import { useNoteBox } from "../composables/useNotes";
import { usePhoneBack } from "../composables/usePhoneBack";
import { useToday } from "../composables/useToday";
import { formatChangedDay } from "../dates";
import { noteBoxes, noteText } from "../notes";
import { oneLine } from "../oneLine";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";

// One note: a box for its name, one for the rest, and its bin. Mounted once
// the notes loaded: text typed before would go under the stored text. The id is
// read once.
const props = defineProps<{ noteId: string }>();

const back = usePhoneBack();
const today = useToday();
const { text, pending, stored, changedAt, error, flush, remove } = useNoteBox(
  props.noteId,
);

// ============= The two boxes =============

const boxes = computed(() => noteBoxes(text.value));
const name = computed({
  get: () => boxes.value.name,
  set: (typed: string) => {
    text.value = noteText({ ...boxes.value, name: oneLine(typed) });
  },
});
const body = computed({
  get: () => boxes.value.body,
  set: (typed: string) => {
    text.value = noteText({ ...boxes.value, body: typed });
  },
});

const nameBox = useTemplateRef("nameBox");
const bodyBox = useTemplateRef("bodyBox");

// An empty note is there to be typed in.
onMounted(() => {
  if (text.value === "") nameBox.value?.focus();
});

function removeNote() {
  remove();
  back();
}
</script>

<template>
  <div class="phone-note-box">
    <Section class="card-section">
      <GrowingText
        ref="nameBox"
        v-model="name"
        plain
        serif
        class="name"
        enterkeyhint="next"
        aria-label="Name of the note"
        placeholder="Name"
        @keydown.enter.prevent="bodyBox?.focus()"
        @blur="flush"
      />
      <GrowingText
        ref="bodyBox"
        v-model="body"
        plain
        serif
        class="page"
        aria-label="Note"
        placeholder="Note"
        @blur="flush"
      />
    </Section>
    <div class="foot">
      <PhoneSaveStatus
        :pending="pending"
        :failed="error !== null"
        :stored="stored"
        @retry="flush"
      />
      <span v-if="changedAt !== undefined" class="changed">
        Changed {{ formatChangedDay(changedAt, today) }}
      </span>
    </div>
    <Teleport defer to="#phone-bar-slot">
      <Confirm
        title="Delete this note?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton
          variant="danger"
          aria-label="Delete this note"
          @click="removeNote"
        >
          <Icon :icon="Trash2" :size="20" />
        </IconButton>
      </Confirm>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-note-box {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  gap: 0.5rem;
}
// The card fills the screen, and grows with the text.
.card-section,
.card-section :deep(.card) {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
}
.phone-note-box textarea.name {
  min-height: 48px;
  border-bottom: 1px solid var(--color-border-soft);
  font-size: 1.5rem;
}
.phone-note-box textarea.page {
  flex: 1 0 auto;
}
.foot {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  min-height: 1.75rem;
}
.changed {
  @include p.note;
  margin-left: auto;
}
</style>
