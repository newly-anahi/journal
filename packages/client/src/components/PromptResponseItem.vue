<script setup lang="ts">
import { Confirm, Icon, IconButton, TextArea } from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { ref, watch } from "vue";

import { useAutosave } from "../composables/useAutosave";
import VoiceNotes from "./VoiceNotes.vue";

// A prompt's text plus its response, typed into a local draft and autosaved.
// `save` is the owner's action and resolves to whether it worked; the draft
// never reads the saved text back. Emits intent, owns no other data.
const props = defineProps<{
  id: string;
  promptText: string;
  response: string | null;
  save: (text: string) => Promise<boolean>;
}>();

const emit = defineEmits<{ remove: [] }>();

const draft = ref(props.response ?? "");
const autosave = useAutosave((text: string) => props.save(text));

watch(draft, (text) => autosave.schedule(text));

// A pending save would target a response that is about to be deleted.
function remove() {
  autosave.cancel();
  emit("remove");
}
</script>

<template>
  <div class="response-item">
    <div class="response-item-header">
      <p class="prompt-text">{{ promptText }}</p>
      <Confirm
        title="Remove this prompt?"
        message="Your response will be deleted too."
        confirm-label="Remove"
        variant="danger"
      >
        <IconButton variant="danger" aria-label="Remove prompt" @click="remove">
          <Icon :icon="Trash2" :size="14" />
        </IconButton>
      </Confirm>
    </div>
    <TextArea
      v-model="draft"
      placeholder="Your response..."
      class="response-input"
      @blur="autosave.flush"
    />
    <VoiceNotes :prompt-response-id="id" />
  </div>
</template>

<style scoped lang="scss">
.response-item-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}
.prompt-text {
  font-family: var(--font-serif);
  font-size: 0.95rem;
  margin: 0;
  color: var(--color-text);
}
.response-input {
  min-height: 70px;
}
</style>
