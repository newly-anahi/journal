<script setup lang="ts">
import { TextArea } from "@journal/ui-common";
import { ref, watch } from "vue";

import { useAutosave } from "../composables/useAutosave";

// The answer box of one prompt: a local draft, autosaved. `save` is the
// owner's action and resolves to whether it worked; the draft never reads the
// saved text back.
const props = defineProps<{
  response: string | null;
  save: (text: string) => Promise<boolean>;
}>();

const draft = ref(props.response ?? "");
const autosave = useAutosave((text: string) => props.save(text));

watch(draft, (text) => autosave.schedule(text));

defineExpose({ cancel: autosave.cancel });
</script>

<template>
  <TextArea
    v-model="draft"
    placeholder="Your response..."
    class="answer-input"
    @blur="autosave.flush"
  />
</template>

<style scoped lang="scss">
.answer-input {
  min-height: 70px;
}
</style>
