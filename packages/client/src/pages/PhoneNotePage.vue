<script setup lang="ts">
import { useRoute } from "vue-router";

import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneNoteBox from "../components/PhoneNoteBox.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useLoad } from "../composables/useLoad";
import { useNotes } from "../composables/useNotes";

// One note. An id with no note is an empty box: a new one, or deleted elsewhere.
const route = useRoute();
const { loaded, loadNotes } = useNotes();

const { error: loadError, load } = useLoad();
if (!loaded.value) load(loadNotes);

const noteId = String(route.params.id);
</script>

<template>
  <PhoneScreen class="phone-note">
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`Notes didn't load: ${loadError}`"
      :retry="() => load(loadNotes)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <PhoneNoteBox v-else :note-id="noteId" />
  </PhoneScreen>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-note {
  display: flex;
  flex-direction: column;
}
.note {
  @include p.screen-note;
}
</style>
