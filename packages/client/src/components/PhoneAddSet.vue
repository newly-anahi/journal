<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";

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
    <button type="button" class="opener" @click="adding = true">
      Add a set
    </button>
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
