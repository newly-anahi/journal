<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { type RouteLocationRaw, useRouter } from "vue-router";

import { useAction } from "../composables/useAction";
import { useEntries } from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useQuietReturn } from "../composables/useQuietReturn";
import { stepHabit } from "../quietReturn";

// One small step after time away. Nothing here counts what was missed.
const router = useRouter();
const { habits, loaded, loadHabits, markHabitDone } = useHabits();
const { findEntry, createEntry } = useEntries();
const { today, done, finishStep, endQuiet } = useQuietReturn();
const { error, attemptOnce } = useAction();

const loadFailed = ref(false);
const habit = computed(() => stepHabit(habits.value, today.value));

// A failed load isn't shown: writing a line is the step then.
if (!loaded.value) {
  loadHabits().catch(() => {
    loadFailed.value = true;
  });
}

function tick(id: string) {
  return attemptOnce("done", async () => {
    await markHabitDone(id, today.value);
    finishStep();
  });
}

// The route changes underneath first, so the day left open never shows.
async function leaveTo(location: RouteLocationRaw) {
  await router.replace(location);
  endQuiet();
}

function write() {
  return attemptOnce("write", async () => {
    const date = DateTime.now().toISODate();
    if (findEntry(date) === undefined) await createEntry(date);

    await leaveTo({ name: "phone-entry", params: { date } });
  });
}
</script>

<template>
  <section class="quiet-screen">
    <div class="step">
      <h1 class="greeting">Welcome back</h1>
      <p v-if="done" class="large" role="status">That's enough for today.</p>
      <template v-else-if="loaded && habit">
        <div>
          <p class="habit-name">{{ habit.text }}</p>
          <p class="large">{{ habit.minimum }}</p>
        </div>
        <Button variant="accent" class="action" @click="tick(habit.id)">
          Done
        </Button>
      </template>
      <template v-else-if="loaded || loadFailed">
        <p class="large">Write one line about today</p>
        <Button variant="accent" class="action" @click="write">Write</Button>
      </template>
      <Alert v-if="error !== null">{{ error }}</Alert>
    </div>
    <Button class="show-all" @click="leaveTo({ name: 'phone-home' })">
      Show everything
    </Button>
  </section>
</template>

<style scoped lang="scss">
.quiet-screen {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 0;
  overflow-y: auto;
  padding: 1.5rem;
  padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));
  font-family: var(--font-sans);
  text-align: center;
}
.step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rem;
  // Centred, and still scrollable from the top when taller than the screen.
  margin-block: auto;
  overflow-wrap: anywhere;

  p {
    margin: 0;
  }
}
.greeting {
  margin: 0;
  font-size: 1rem;
  font-weight: 400;
  color: var(--color-text-muted);
}
.habit-name {
  font-size: 1rem;
  color: var(--color-text-muted);
}
.large {
  font-family: var(--font-serif);
  font-size: 2rem;
  line-height: 1.3;
  color: var(--color-text);
}
.button.action {
  justify-content: center;
  min-width: 10rem;
}
.button.show-all {
  flex-shrink: 0;
  border-color: transparent;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
// Dialogs are teleported to the body, so hiding the layout doesn't hide them.
// Hidden rather than closed: typed text stays.
:global(body:has(.quiet-screen) .modal-backdrop) {
  display: none;
}
</style>
