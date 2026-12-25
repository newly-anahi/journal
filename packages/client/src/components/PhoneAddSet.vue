<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";

import { NEW_SET, usePromptBank } from "../composables/usePromptBank";
import PhoneNewSetDialog from "./PhoneNewSetDialog.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// "Add a set": asks for its name, then opens it.
const router = useRouter();
const { addSet, isUnsent } = usePromptBank();

const adding = ref(false);

function open(id: string) {
  adding.value = false;
  return router.push({ name: "phone-set", params: { id } });
}

// A late reply mustn't pull the reader off the screen they're on.
let left = false;
onBeforeUnmount(() => {
  left = true;
});

async function retry() {
  const id = await addSet();
  if (id !== undefined && !left) await open(id);
}
</script>

<template>
  <div class="phone-add-set">
    <button type="button" class="opener" @click="adding = true">
      Add a set
    </button>
    <PhoneNotSaved v-if="isUnsent(NEW_SET)" @retry="retry" />
    <PhoneNewSetDialog v-if="adding" @close="adding = false" @added="open" />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.opener {
  @include p.link;
  width: 100%;
}
</style>
