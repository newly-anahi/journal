<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";

import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneNewSetDialog from "./PhoneNewSetDialog.vue";

// "Add a set": asks for its name, then opens it.
const router = useRouter();

const adding = ref(false);

function open(id: string) {
  adding.value = false;
  return router.push({ name: "phone-set", params: { id } });
}
</script>

<template>
  <div class="phone-add-set">
    <PhoneAddRow label="Add a set" @add="adding = true" />
    <PhoneNewSetDialog v-if="adding" @close="adding = false" @added="open" />
  </div>
</template>
