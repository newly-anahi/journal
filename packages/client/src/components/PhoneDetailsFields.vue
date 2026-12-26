<script setup lang="ts">
import { Field, GrowingText, TextInput } from "@journal/ui-common";

import MapLink from "./MapLink.vue";

// The description and location boxes of a form. "" for none.
const description = defineModel<string>("description", { required: true });
const location = defineModel<string>("location", { required: true });
</script>

<template>
  <div class="phone-details-fields">
    <Field label="Description">
      <GrowingText v-model="description" />
    </Field>
    <Field label="Location">
      <TextInput v-model="location" placeholder="Address, place or maps link" />
    </Field>
    <MapLink v-if="location.trim() !== ''" :location="location" />
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// Shown in a modal, outside the phone layout, so sizes are set here.
.phone-details-fields {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

  .text-input {
    width: 100%;
    min-width: 0;
    min-height: r.$touch-target;
    box-sizing: border-box;
    font-size: 16px;
  }
}
.map-link {
  min-height: r.$touch-target;
}
</style>
