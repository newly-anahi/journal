<script setup lang="ts">
import { useDateParam } from "../composables/useDateParam";
import { useToday } from "../composables/useToday";
import PhoneDayAheadPage from "./PhoneDayAheadPage.vue";
import PhoneDayPage from "./PhoneDayPage.vue";

// A date's screen, keyed by date: one to come is its own, until it arrives.
const date = useDateParam().value;
const today = useToday();
</script>

<template>
  <PhoneDayAheadPage v-if="date > today" :date="date" />
  <PhoneDayPage v-else />
</template>
