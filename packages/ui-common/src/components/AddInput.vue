<script setup lang="ts">
import { Plus } from "lucide-vue-next";
import { ref } from "vue";

import Button from "./Button.vue";
import Icon from "./Icon.vue";
import TextInput from "./TextInput.vue";

// A text input with an "Add" button. Passes the trimmed text to `add`, nothing
// when it's blank, and gets it back when `add` resolves to false.
const props = defineProps<{
  placeholder?: string;
  /** Resolves to whether the text was added. */
  add: (text: string) => Promise<boolean>;
}>();

const text = ref("");

async function submit() {
  const trimmed = text.value.trim();
  if (trimmed === "") return;

  // Cleared at once, so a double click or a repeated Enter adds the text once.
  text.value = "";
  const added = await props.add(trimmed);
  if (added) return;

  // Goes before anything typed meanwhile.
  text.value = text.value === "" ? trimmed : `${trimmed} ${text.value}`;
}
</script>

<template>
  <div class="add-input">
    <TextInput
      v-model="text"
      :placeholder="placeholder"
      @keyup.enter="submit"
    />
    <Button @click="submit">
      <Icon :icon="Plus" :size="14" />
      Add
    </Button>
  </div>
</template>

<style scoped lang="scss">
.add-input {
  display: flex;
  gap: 0.5rem;

  .text-input {
    flex: 1;
    min-width: 0;
  }
}
</style>
