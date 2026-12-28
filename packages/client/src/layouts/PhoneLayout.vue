<script setup lang="ts">
import {
  closeTop,
  Icon,
  IconButton,
  useKeyboardOpen,
} from "@journal/ui-common";
import {
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Cog,
  ListChecks,
  Sun,
} from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";

import { formatMonthTitle } from "../calendarMonth";
import ConnectionHelp from "../components/ConnectionHelp.vue";
import PhoneSwipe from "../components/PhoneSwipe.vue";
import UnsentFiles from "../components/UnsentFiles.vue";
import { trackReturns } from "../composables/useAppReturn";
import { useCalendarView } from "../composables/useCalendarView";
import { useConnection } from "../composables/useConnection";
import { useDateParam } from "../composables/useDateParam";
import { useLastList } from "../composables/useLastList";
import { trackTaps } from "../composables/useNotificationTap";
import { trackNotifications } from "../composables/useNotifications";
import { usePhoneBack } from "../composables/usePhoneBack";
import { useTimeBox } from "../composables/useTimeBox";
import { useToday } from "../composables/useToday";
import { formatHeaderDay, formatWeekOf } from "../dates";
import { dayFromQuery } from "../dayColumn";
import { litTab } from "../phoneRoutes";
import { startOver } from "../places";
import { type Beside, sidesOf } from "../screenSwipe";
import { weekFromQuery, weekStartOf } from "../weekReview";

// The phone app's frame: a header, the routed screen, the tabs.
const route = useRoute();
const router = useRouter();
const date = useDateParam();
const today = useToday();
const { unreachable } = useConnection();
const keyboardOpen = useKeyboardOpen();
const back = usePhoneBack();
const { box, dropBox } = useTimeBox();
const { view, retap, leftDay } = useCalendarView();
const lastList = useLastList();

trackReturns();
trackNotifications();
trackTaps();

// Android's Back asks the page. False sends the app to the background.
window.journalBack = () => closeTop() || dropBox() || back();
onBeforeUnmount(() => {
  delete window.journalBack;
});

const tabs = [
  { name: "phone-day", label: "Today", icon: Sun },
  { name: "phone-week", label: "Week", icon: CalendarRange },
  { name: "phone-lists", label: "Lists", icon: ListChecks },
  { name: "phone-calendar", label: "Calendar", icon: Calendar },
];
const lit = computed(() => {
  const place = {
    name: route.name,
    date: date.value,
    from: route.query.from,
  };
  return litTab(place, today.value);
});

const isDay = computed(() => route.name === "phone-day");
const isWeek = computed(() => route.name === "phone-week");
const isSettings = computed(() => route.name === "phone-settings");

// The screens opened over a tab: a Back header and no tabs.
const overTitle = computed(() => {
  if (isSettings.value) return "Settings";
  if (route.name === "phone-question") {
    return formatHeaderDay(date.value, today.value);
  }
  if (route.name === "phone-note") return "Note";
  return route.name === "phone-set" ? "Question set" : undefined;
});
// On the columns, the left one's month.
const title = computed(() => {
  if (route.name === "phone-calendar") {
    const named = dayFromQuery(route.query.day, today.value);
    const left = leftDay.value ?? named;
    return formatMonthTitle(left.slice(0, 7));
  }
  if (route.name === "phone-month") return "Calendar";
  return tabs.find((tab) => tab.name === route.name)?.label;
});
const showTabs = computed(
  () => overTitle.value === undefined && !keyboardOpen.value,
);

const dayTitle = computed(() => {
  if (date.value === "") return "";

  const day = formatHeaderDay(date.value, today.value);
  const yesterday = DateTime.fromISO(today.value).minus({ days: 1 });
  const tomorrow = DateTime.fromISO(today.value).plus({ days: 1 });
  if (date.value === today.value) return `Today, ${day}`;
  if (date.value === yesterday.toISODate()) return `Yesterday, ${day}`;
  if (date.value === tomorrow.toISODate()) return `Tomorrow, ${day}`;
  return day;
});

const week = computed(() => weekFromQuery(route.query.week, today.value));
const thisWeek = computed(() => weekStartOf(today.value));
const weekTitle = computed(() => formatWeekOf(week.value, today.value));

// What the arrows and a swipe lead to.
const sides = computed(() => {
  const place = { name: route.name, date: date.value, query: route.query };
  return sidesOf(place, today.value);
});

function goTo(side: Beside | null | undefined) {
  if (side) return router.replace(side.to);
}

// Today opens today, whatever day was showing.
// Week names its week, so midnight doesn't move it.
// Calendar opens on the view used last, Lists on the list.
function tabLocation(name: string) {
  if (name === "phone-calendar" && view.value === "month") {
    return { name: "phone-month" };
  }
  if (name === "phone-week") return { name, query: { week: thisWeek.value } };
  if (name === "phone-lists") return { name, query: { list: lastList.value } };
  if (name !== "phone-day") return { name };
  return { name, params: { date: today.value } };
}

// Even one that leaves the address as it was starts at the top.
// The columns' address may not change either: they're told of the tap.
function onTab(name: string) {
  startOver();
  if (name === "phone-calendar" && route.name === name) retap();
}
</script>

<template>
  <div class="phone-layout">
    <!-- A banner only: a reload or a navigation would lose unsaved text. -->
    <ConnectionHelp v-if="unreachable" class="connection-banner" />
    <UnsentFiles />
    <!-- A screen teleports its own buttons into `#phone-bar-slot`. -->
    <header class="top-bar" :class="{ dated: isDay }">
      <template v-if="overTitle !== undefined">
        <IconButton aria-label="Back" @click="back">
          <Icon :icon="ChevronLeft" :size="20" />
        </IconButton>
        <h1 class="title">{{ overTitle }}</h1>
        <div id="phone-bar-slot" class="bar-slot" />
      </template>
      <template v-else>
        <template v-if="isDay">
          <IconButton aria-label="Previous day" @click="goTo(sides?.previous)">
            <Icon :icon="ChevronLeft" :size="20" />
          </IconButton>
          <h1 class="title">{{ dayTitle }}</h1>
          <div id="phone-bar-slot" class="bar-slot" />
          <IconButton aria-label="Next day" @click="goTo(sides?.next)">
            <Icon :icon="ChevronRight" :size="20" />
          </IconButton>
        </template>
        <template v-else-if="isWeek">
          <IconButton aria-label="Previous week" @click="goTo(sides?.previous)">
            <Icon :icon="ChevronLeft" :size="20" />
          </IconButton>
          <h1 class="title">{{ weekTitle }}</h1>
          <IconButton aria-label="Next week" @click="goTo(sides?.next)">
            <Icon :icon="ChevronRight" :size="20" />
          </IconButton>
        </template>
        <h1 v-else class="title">{{ title }}</h1>
        <RouterLink
          :to="{ name: 'phone-settings' }"
          class="settings-link"
          aria-label="Settings"
        >
          <Icon :icon="Cog" :size="20" />
        </RouterLink>
      </template>
    </header>
    <!-- A screen teleports what stands still over the swipe into it. -->
    <div id="phone-switch-slot" />
    <PhoneSwipe class="swipe" :class="{ lowest: !showTabs }" :sides="sides">
      <main class="content">
        <!-- A day and its questions share one page, so the key is the date. -->
        <RouterView v-slot="{ Component }">
          <component :is="Component" :key="date || String(route.name)" />
        </RouterView>
      </main>
    </PhoneSwipe>
    <div v-show="showTabs" class="tabs">
      <nav class="bottom-bar" :inert="box !== null">
        <RouterLink
          v-for="tab in tabs"
          :key="tab.name"
          :to="tabLocation(tab.name)"
          replace
          class="tab"
          :class="{ active: lit === tab.name }"
          :aria-current="lit === tab.name ? 'page' : undefined"
          @click="onTab(tab.name)"
        >
          <Icon :icon="tab.icon" :size="20" />
          {{ tab.label }}
        </RouterLink>
      </nav>
      <!-- A screen teleports what lies over the tabs into it. -->
      <div id="phone-tabs-slot" />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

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
  gap: 0.125rem;
  flex-shrink: 0;
  min-height: 52px;
  padding: 0.25rem 0.5rem 0;
}
.title {
  flex: 1;
  margin: 0;
  padding-inline: 0.5rem;
  font-size: 1.0625rem;
  font-weight: 600;
}
.bar-slot {
  display: flex;
}
// On a day the buttons sit right after the date.
.dated {
  .title {
    flex: 0 1 auto;
  }

  .bar-slot {
    flex: 1;
  }
}
.settings-link {
  @include p.link;
  justify-content: center;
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
// Without the tabs, which else clear the system's bar.
.swipe.lowest {
  // The Android app sets the variable to 0 while the keyboard is up.
  padding-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom));
}
.tabs {
  position: relative;
  flex-shrink: 0;
}
.bottom-bar {
  display: flex;
  background: var(--color-surface-raised);
  border-top: 1px solid var(--color-border-soft);
  padding-bottom: env(safe-area-inset-bottom);
}
.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: 54px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  text-decoration: none;

  &.active {
    color: var(--color-accent-strong);
    font-weight: 700;
    box-shadow: inset 0 3px 0 var(--color-accent);
  }
}
</style>
