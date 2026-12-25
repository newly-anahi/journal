<script setup lang="ts">
import { Icon, IconButton } from "@journal/ui-common";
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ListChecks,
  Star,
} from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import ConnectionHelp from "../components/ConnectionHelp.vue";
import QuietScreen from "../components/QuietScreen.vue";
import UnsentRecordings from "../components/UnsentRecordings.vue";
import { trackReturns } from "../composables/useAppReturn";
import { useConnection } from "../composables/useConnection";
import { useDateParam } from "../composables/useDateParam";
import { trackMorningList } from "../composables/useMorningList";
import { useQuietReturn } from "../composables/useQuietReturn";
import { useShownDate } from "../composables/useShownDate";
import { formatDisplayDate } from "../dates";

// The phone app's frame: a date header, the routed tab, a bottom bar.
const route = useRoute();
const router = useRouter();
const routeDate = useDateParam();
const { unreachable } = useConnection();
const { quiet, today, trackOpens } = useQuietReturn();

trackOpens();
trackReturns();
trackMorningList();

const tabs = [
  { name: "phone-entry", label: "Journal", icon: BookOpen },
  { name: "phone-questions", label: "Questions", icon: CircleHelp },
  { name: "phone-todos", label: "Todos", icon: ListChecks },
  { name: "phone-bucket", label: "Bucket list", icon: Star },
  { name: "phone-calendar", label: "Calendar", icon: CalendarDays },
];

// The calendar has no day in its path, so the last day shown keeps the day
// tabs pointing at it.
const { shownDate } = useShownDate();
watch(
  routeDate,
  (date) => {
    if (date !== "") shownDate.value = date;
  },
  { immediate: true },
);

const isSettings = computed(() => route.name === "phone-settings");
const isDayTab = computed(
  () => route.name !== "phone-calendar" && !isSettings.value,
);

function tabLocation(name: string) {
  if (name === "phone-calendar") return { name };
  return { name, params: { date: shownDate.value } };
}

// Same tab, another day; a question's index doesn't carry over.
function goToDay(days: number) {
  const next = DateTime.fromISO(shownDate.value, { zone: "utc" }).plus({
    days,
  });

  return router.replace({
    name: route.name,
    params: { date: next.toISODate() },
  });
}

// Nothing to go back to when the app opened on Settings.
function goBack() {
  if (window.history.state?.back) router.back();
  else router.replace({ name: "phone-home" });
}
</script>

<template>
  <div class="phone-layout">
    <!-- Hidden, not removed, under the quiet screen: an add box may hold unsaved text. -->
    <header v-show="!quiet" class="top-bar">
      <template v-if="isSettings">
        <IconButton aria-label="Back" @click="goBack">
          <Icon :icon="ChevronLeft" :size="20" />
        </IconButton>
        <h1 class="title">Settings</h1>
      </template>
      <template v-else>
        <template v-if="isDayTab">
          <IconButton aria-label="Previous day" @click="goToDay(-1)">
            <Icon :icon="ChevronLeft" :size="20" />
          </IconButton>
          <button
            type="button"
            class="date-button"
            @click="router.push({ name: 'phone-calendar' })"
          >
            {{ formatDisplayDate(shownDate) }}
          </button>
          <IconButton aria-label="Next day" @click="goToDay(1)">
            <Icon :icon="ChevronRight" :size="20" />
          </IconButton>
        </template>
        <h1 v-else class="title">Calendar</h1>
        <RouterLink :to="{ name: 'phone-settings' }" class="settings-link">
          Settings
        </RouterLink>
      </template>
    </header>
    <!-- A banner only: a reload or a navigation would lose unsaved text. -->
    <ConnectionHelp v-if="unreachable" class="connection-banner" />
    <UnsentRecordings />
    <main v-show="!quiet" class="content">
      <RouterView />
    </main>
    <nav v-show="!quiet && !isSettings" class="bottom-bar">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.name"
        :to="tabLocation(tab.name)"
        replace
        class="tab"
        :class="{ active: route.name === tab.name }"
      >
        <Icon :icon="tab.icon" :size="20" />
        <span>{{ tab.label }}</span>
      </RouterLink>
    </nav>
    <QuietScreen v-if="quiet" :key="today" />
  </div>
</template>

<style scoped lang="scss">
.phone-layout {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 30rem;
  height: 100vh;
  height: 100dvh;
  margin-inline: auto;
  padding-top: env(safe-area-inset-top);
  box-sizing: border-box;
  font-family: var(--font-sans);
}
.top-bar {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
  padding: 0.25rem 0.5rem;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
.date-button,
.title {
  flex: 1;
  min-height: 44px;
  margin: 0;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-text);
  font-family: var(--font-serif);
  font-size: 1.125rem;
  font-weight: 600;
  text-align: center;
}
.date-button {
  cursor: pointer;
}
.title {
  display: flex;
  align-items: center;
  justify-content: center;
}
.settings-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin-left: 0.25rem;
  color: var(--color-accent-strong);
  font-size: 0.875rem;
}
.connection-banner {
  flex-shrink: 0;
  padding: 0.5rem;
  border-bottom: 1px solid var(--color-border);
}
.content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
.bottom-bar {
  display: flex;
  flex-shrink: 0;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  padding-bottom: env(safe-area-inset-bottom);
}
.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: 44px;
  padding: 0.25rem 0;
  color: var(--color-text-muted);
  font-size: 0.6875rem;
  text-decoration: none;

  &.active {
    color: var(--color-accent-strong);
    font-weight: 600;
  }
}
</style>
