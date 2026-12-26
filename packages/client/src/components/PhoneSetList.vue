<script setup lang="ts">
import { ListRow, Section } from "@journal/ui-common";
import { useRouter } from "vue-router";

import { onAppReturn } from "../composables/useAppReturn";
import { shownSetDays, usePromptBank } from "../composables/usePromptBank";
import { formatWeekdays } from "../dates";
import PhoneAddSet from "./PhoneAddSet.vue";
import PhoneList from "./PhoneList.vue";

// Every question set, and "Add a set". A tap opens one.
const emit = defineEmits<{ ready: [] }>();

const router = useRouter();
const { bank, loaded, error, loadPromptBank } = usePromptBank();

loadPromptBank();
onAppReturn(loadPromptBank);

function daysLabel(days: number[]): string {
  return days.length === 0 ? "Only when you add it" : formatWeekdays(days);
}

function open(id: string) {
  return router.push({ name: "phone-set", params: { id } });
}
</script>

<template>
  <PhoneList
    class="phone-set-list"
    :loaded="loaded"
    :error="error"
    name="Question sets"
    :retry="loadPromptBank"
    :is-empty="bank.length === 0"
    empty="Questions to answer on the days you pick, grouped into sets."
    @ready="emit('ready')"
  >
    <Section>
      <PhoneAddSet />
      <ListRow v-for="set in bank" :key="set.id" opens @open="open(set.id)">
        {{ set.name }}
        <template #below>{{ daysLabel(shownSetDays(set)) }}</template>
        <template v-if="set.prompts.length === 0" #note>
          No questions yet
        </template>
      </ListRow>
    </Section>
  </PhoneList>
</template>
