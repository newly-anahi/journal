<script setup lang="ts">
import { Section } from "@journal/ui-common";

import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// A part of a day: its heading, today a link to the whole list, then once
// `ready` its failure or the slot. A past day has none that holds nothing: it's
// hidden, never removed, so a finger on it keeps being heard.
defineProps<{
  title: string;
  /** The link's words. */
  all: string;
  /** The list it opens, none for todos. */
  list?: string;
  isToday: boolean;
  ready: boolean;
  isEmpty: boolean;
  failure: string | null;
  retry: () => unknown;
}>();
</script>

<template>
  <Section
    v-show="isToday || !ready || !isEmpty || failure !== null"
    class="phone-day-section"
    :title="title"
  >
    <template v-if="isToday" #link>
      <RouterLink
        :to="{ name: 'phone-lists', query: { list, from: 'day' } }"
        class="link"
      >
        {{ all }}
      </RouterLink>
    </template>
    <template v-if="ready">
      <PhoneLoadFailure
        v-if="failure !== null"
        :message="failure"
        :retry="retry"
      />
      <slot v-else />
    </template>
  </Section>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.link {
  @include p.link;
}
</style>
