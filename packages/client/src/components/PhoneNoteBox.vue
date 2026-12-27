<script setup lang="ts">
import { Confirm, GrowingText, Icon, IconButton } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { onMounted, useTemplateRef } from "vue";

import { useNoteBox } from "../composables/useNotes";
import { usePhoneBack } from "../composables/usePhoneBack";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";

// One note's box and its bin. Mounted once the notes loaded: typing over a note
// that hasn't loaded would replace it. The id is read once.
const props = defineProps<{ noteId: string }>();

const back = usePhoneBack();
const { text, pending, stored, error, flush, remove } = useNoteBox(
  props.noteId,
);

const box = useTemplateRef("box");

// An empty note is there to be typed in.
onMounted(() => {
  if (text.value === "") box.value?.focus();
});

function removeNote() {
  remove();
  back();
}
</script>

<template>
  <div class="phone-note-box">
    <GrowingText
      ref="box"
      v-model="text"
      plain
      serif
      class="page"
      aria-label="Note"
      placeholder="The first line is its name"
      @blur="flush"
    />
    <PhoneSaveStatus
      class="status"
      :pending="pending"
      :failed="error !== null"
      :stored="stored"
      @retry="flush"
    />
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
.phone-note-box {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
}
// Fills the screen, and grows with its text.
.phone-note-box textarea.page {
  flex: 1 0 auto;
}
.status {
  min-height: 1.75rem;
}
</style>
