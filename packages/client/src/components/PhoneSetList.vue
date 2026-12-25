<script setup lang="ts">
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
    <template v-else>
      <PhoneAddSet />
      <button
        v-for="set in bank"
        :key="set.id"
        type="button"
        class="set"
        @click="open(set.id)"
      >
        <span class="name">
          {{ shownSetName(set) }}
          <small class="days">{{ daysLabel(shownSetDays(set)) }}</small>
        </span>
        <small class="count">{{ countLabel(set.prompts.length) }}</small>
        <span class="chevron" aria-hidden="true">&#8250;</span>
      </button>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-set-list {
  @include p.card;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.set {
  @include p.bare;
  @include p.row;
}
.name {
  flex: 1;
  min-width: 0;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;
}
.days {
  @include p.note;
  display: block;
}
.count {
  @include p.note;
}
.chevron {
  @include p.chevron;
}
.note {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
