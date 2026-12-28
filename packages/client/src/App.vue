<script setup lang="ts">
import { Alert, useTheme } from "@journal/ui-common";
import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import ConnectionHelp from "./components/ConnectionHelp.vue";
import RetryButton from "./components/RetryButton.vue";
import { useAuth } from "./composables/useAuth";
import { useConnection } from "./composables/useConnection";
import { useEntries } from "./composables/useEntries";
import PhoneLayout from "./layouts/PhoneLayout.vue";
import { loadAhead } from "./loadAhead";
import { restoreUploads } from "./restoreUploads";
import { matchSystemBars } from "./shell";

const { unlocked, statusError } = useAuth();
const { loadEntries } = useEntries();
const { unreachable } = useConnection();
const route = useRoute();
const router = useRouter();
const { theme } = useTheme();

// Not before the first navigation: the frame would mount over a locked journal.
const isFramed = computed(
  () => route.matched.length > 0 && route.meta.public !== true,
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

// Entries, and what this device kept unsent, load once the journal is unlocked, not at mount: before that every
// API call would 401.
watch(
  unlocked,
  (isUnlocked) => {
    if (!isUnlocked) return;

    loadEntries();
    restoreUploads();
    // It waits for what the first screen asks for.
    loadAhead();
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
  <PhoneLayout v-else-if="isFramed" />
  <!-- Login and setup. -->
  <main v-else class="bare-page">
    <RouterView />
  </main>
</template>

<style scoped lang="scss">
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
.bare-page {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: env(safe-area-inset-top) env(safe-area-inset-right)
    env(safe-area-inset-bottom) env(safe-area-inset-left);
  box-sizing: border-box;
}
</style>
