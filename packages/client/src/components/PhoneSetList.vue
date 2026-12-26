<script setup lang="ts">
import { ListRow, Section } from "@journal/ui-common";
import { useRouter } from "vue-router";

import { onAppReturn } from "../composables/useAppReturn";
import {
  shownSetDays,
  shownSetName,
  usePromptBank,
} from "../composables/usePromptBank";
import { formatWeekdays } from "../dates";
import PhoneAddSet from "./PhoneAddSet.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// Every question set, and "Add a set". A tap opens one.
const router = useRouter();
const { bank, loaded, error, loadPromptBank } = usePromptBank();

loadPromptBank();
onAppReturn(loadPromptBank);

function countLabel(count: number): string {
  if (count === 0) return "No questions yet";

  return count === 1 ? "1 question" : `${count} questions`;
}

function daysLabel(days: number[]): string {
  return days.length === 0 ? "Only when you add it" : formatWeekdays(days);
}

function open(id: string) {
  return router.push({ name: "phone-set", params: { id } });
}
</script>

<template>
  <div class="phone-set-list">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`Question sets didn't load: ${error}`"
      :retry="loadPromptBank"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <Section v-else>
      <PhoneAddSet />
      <ListRow v-for="set in bank" :key="set.id" opens @open="open(set.id)">
        {{ shownSetName(set) }}
        <template #below>{{ daysLabel(shownSetDays(set)) }}</template>
        <template #note>{{ countLabel(set.prompts.length) }}</template>
      </ListRow>
    </Section>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.note {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
