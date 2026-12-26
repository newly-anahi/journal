<script setup lang="ts">
import { Alert, useIsPhone, useTheme } from "@journal/ui-common";
import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import AppSidebar from "./components/AppSidebar.vue";
import BackBar from "./components/BackBar.vue";
import ConnectionHelp from "./components/ConnectionHelp.vue";
import RetryButton from "./components/RetryButton.vue";
import UnsentRecordings from "./components/UnsentRecordings.vue";
import { useAuth } from "./composables/useAuth";
import { useConnection } from "./composables/useConnection";
import { useEntries } from "./composables/useEntries";
import PhoneLayout from "./layouts/PhoneLayout.vue";
import { restoreClips } from "./restoreClips";
import { matchSystemBars } from "./shell";

const { unlocked, statusError } = useAuth();
const { loadEntries } = useEntries();
const { unreachable } = useConnection();
const isPhone = useIsPhone();
const route = useRoute();
const router = useRouter();
const { theme } = useTheme();

// Phone: "/entries" is the list, every other signed-in route a screen reached from it.
// Desktop: the sidebar always shows; "/entries" has an empty main area.
const isPhoneMode = computed(() => route.meta.phone === true);
const isListScreen = computed(() => route.meta.listScreen === true);
const showList = computed(
  () => unlocked.value && (!isPhone.value || isListScreen.value),
);
const showMain = computed(() => !isPhone.value || !isListScreen.value);
const showBack = computed(
  () => unlocked.value && isPhone.value && !isListScreen.value,
);

// Here, not the phone layout: login and the boot error show the theme too.
watch(theme, matchSystemBars, { immediate: true });

// Navigating to the current route again runs the guard, which reloads the status.
async function retryStatus() {
  statusError.value = null;
  await router.replace({
    path: route.path,
    query: route.query,
    hash: route.hash,
    force: true,
  });
}

// The boot-error screen retries by itself. Watched here: ConnectionHelp
// unmounts at this moment, so an event from it would be dropped.
watch(unreachable, (isUnreachable) => {
  if (!isUnreachable && statusError.value !== null) retryStatus();
});

// Entries, and the voice notes kept here, load once the journal is unlocked, not at mount: before that every
// API call would 401.
watch(
  unlocked,
  (isUnlocked) => {
    if (!isUnlocked) return;

    loadEntries();
    restoreClips();
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="statusError !== null" class="boot-error">
    <ConnectionHelp v-if="unreachable" />
    <template v-else>
      <Alert>{{ statusError }}</Alert>
      <RetryButton @click="retryStatus" />
    </template>
  </div>
  <PhoneLayout v-else-if="isPhoneMode" />
  <div v-else class="app-shell">
    <AppSidebar v-if="showList" />
    <main v-if="showMain" class="main-area">
      <BackBar v-if="showBack" />
      <UnsentRecordings v-if="unlocked" />
      <RouterView />
    </main>
  </div>
</template>

<style scoped lang="scss">
.app-shell {
  display: flex;
  height: 100vh;
  height: 100dvh;
  padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
}
.boot-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  height: 100dvh;
  padding: 1.5rem;
  box-sizing: border-box;
}
.main-area {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
</style>
