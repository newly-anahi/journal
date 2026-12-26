<script setup lang="ts">
import { Field, GrowingText, TextInput } from "@journal/ui-common";

import MapLink from "./MapLink.vue";

// The description and location boxes of a form. "" for none.
const description = defineModel<string>("description", { required: true });
const location = defineModel<string>("location", { required: true });
</script>

<template>
  <Field label="Description">
    <GrowingText v-model="description" />
  </Field>
  <Field label="Location">
    <TextInput v-model="location" placeholder="Address, place or maps link" />
  </Field>
  <MapLink v-if="location.trim() !== ''" :location="location" />
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.map-link {
  min-height: r.$touch-target;
}
</style>
