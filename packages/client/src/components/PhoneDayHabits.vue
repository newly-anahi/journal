<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { useTappedPlace } from "../composables/useNotificationTap";
import { useArrived } from "../composables/usePage";
import { useSectionLoad } from "../composables/useSectionLoad";
import { useToday } from "../composables/useToday";
import { formatTime } from "../dates";
import {
  dayHabits,
  habitCards,
  type HabitCard,
  laterTimes,
} from "../dayHabits";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
import PhoneDaySection from "./PhoneDaySection.vue";
import PhoneHabitRow from "./PhoneHabitRow.vue";

// A day's "Habits", each with its week.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { habits, loaded, loadHabits } = useHabits();
const { failure, retry } = useSectionLoad(loaded, loadHabits, () =>
  emit("settled"),
);

const rows = computed(() =>
  dayHabits(sortHabits(habits.value), props.date, props.today),
);
const hasActiveHabit = computed(() => habits.value.some((h) => h.active));

// ============= Cards =============

const CARD_LABELS: Record<HabitCard["kind"], string> = {
  needed: "Needed today",
  "can-wait": "Can wait",
  later: "Later today",
};

const { notifications, loaded: notificationsLoaded } = useNotifications();

// Today's habits whose notification hadn't come, when last taken.
const later = shallowRef(new Map<string, string>());
// Not waited for: without the notifications, no card for later.
const takeLater = () => {
  const now = DateTime.now();
  const isTaken = props.date === now.toISODate() && notificationsLoaded.value;
  later.value = isTaken ? laterTimes(notifications.value, now) : new Map();
};

const arrived = useArrived();
// Only as the day shows, on a return and on a tap: never under a finger.
watch(
  () => props.ready,
  (ready) => {
    if (ready) takeLater();
  },
  { immediate: true },
);
// Time passed while it stood by.
watch(arrived, (isHere) => {
  if (isHere && props.ready) takeLater();
});
const onVisibilityChange = () => {
  const isVisible = document.visibilityState === "visible";
  if (isVisible && props.ready && arrived.value) takeLater();
};
document.addEventListener("visibilitychange", onVisibilityChange);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onVisibilityChange);
});

// A tapped notification's habit isn't for later any more.
const { todayRow } = useTappedPlace();
watch(todayRow, (row) => {
  const isHabits = row && "section" in row && row.section === "habits";
  if (isHabits && props.ready && arrived.value) takeLater();
});

const cards = computed(() => habitCards(rows.value, later.value));
const firstRows = computed(() => cards.value[0]?.rows ?? []);
// Further cards show only with the rows.
const moreCards = computed(() =>
  props.ready && failure.value === null ? cards.value.slice(1) : [],
);
const firstLabel = computed(() => {
  const first = cards.value[0];
  if (first === undefined || moreCards.value.length === 0) return undefined;

  return CARD_LABELS[first.kind];
});

// Read as the day goes: past midnight nothing here can be held.
const currentDay = useToday();

const adding = ref(false);
// The habit as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Habit | null>(null);
</script>

<template>
  <div class="phone-day-habits">
    <PhoneDaySection
      title="Habits"
      all="All habits"
      list="habits"
      :is-today="date === today"
      :ready="ready"
      :is-empty="rows.length === 0"
      :failure="failure === null ? null : `Habits didn't load: ${failure}`"
      :retry="retry"
      :aria-label="firstLabel"
    >
      <AddRow
        v-if="rows.length === 0 && !hasActiveHabit"
        label="Add a habit"
        @add="adding = true"
      />
      <p v-else-if="rows.length === 0" class="empty">All done this week</p>
      <template v-else>
        <PhoneHabitRow
          v-for="row in firstRows"
          :key="row.habit.id"
          :habit="row.habit"
          :date="date"
          :done="row.done"
          :note="row.time === undefined ? undefined : formatTime(row.time)"
          week
          :holdable="date === currentDay"
          @open="opened = row.habit"
        />
      </template>
    </PhoneDaySection>
    <Section
      v-for="card in moreCards"
      :key="card.kind"
      class="more"
      :aria-label="CARD_LABELS[card.kind]"
    >
      <PhoneHabitRow
        v-for="row in card.rows"
        :key="row.habit.id"
        :habit="row.habit"
        :date="date"
        :done="row.done"
        :note="row.time === undefined ? undefined : formatTime(row.time)"
        week
        :holdable="date === currentDay"
        @open="opened = row.habit"
      />
    </Section>

    <HabitDialog v-if="adding" @close="adding = false" />
    <HabitDialog
      v-if="opened"
      :key="opened.id"
      :habit="opened"
      show-weeks
      @close="opened = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
.more {
  margin-top: 1rem;
}
</style>
