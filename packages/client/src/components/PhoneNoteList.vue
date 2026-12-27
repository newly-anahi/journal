<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { onMounted } from "vue";
import { useRouter } from "vue-router";

import { useLoad } from "../composables/useLoad";
import { useNotes } from "../composables/useNotes";
import { splitNote } from "../notes";
import PhoneList from "./PhoneList.vue";
import PhoneNoteRow from "./PhoneNoteRow.vue";

const emit = defineEmits<{ ready: [] }>();

const router = useRouter();
const { listed, loaded, loadNotes } = useNotes();
const { error: loadError, load } = useLoad();

onMounted(() => {
  if (!loaded.value) load(loadNotes);
});

function open(id: string) {
  router.push({ name: "phone-note", params: { id } });
}

// The note is stored once something is typed in it.
function add() {
  open(crypto.randomUUID());
}
</script>

<template>
  <PhoneList
    class="phone-note-list"
    :loaded="loaded"
    :error="loadError"
    name="Notes"
    :retry="() => load(loadNotes)"
    :is-empty="listed.length === 0"
    empty="Anything to keep that isn't a day's, like films to watch or a message to draft."
    @ready="emit('ready')"
  >
    <Section>
      <AddRow label="Add a note" @add="add" />
      <PhoneNoteRow
        v-for="note in listed"
        :key="note.id"
        :name="splitNote(note.text).name"
        @open="open(note.id)"
      />
    </Section>
  </PhoneList>
</template>
