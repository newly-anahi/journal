<script setup lang="ts">
import { useIsPhone } from "@journal/ui-common";
import { computed, watch } from "vue";
import { useRoute } from "vue-router";

import AppSidebar from "./components/AppSidebar.vue";
import BackBar from "./components/BackBar.vue";
import { useAuth } from "./composables/useAuth";
import { useEntries } from "./composables/useEntries";

const { unlocked } = useAuth();
const { loadEntries } = useEntries();
const isPhone = useIsPhone();
const route = useRoute();

// On a phone the entry list and an entry are separate screens: "/" is the
// list, every other signed-in route is a screen reached from it.
const showList = computed(
  () => unlocked.value && (!isPhone.value || route.path === "/"),
);
const showMain = computed(() => !isPhone.value || route.path !== "/");
const showBack = computed(
  () => unlocked.value && isPhone.value && route.path !== "/",
);

// Entries load once the journal is unlocked, not at mount: before that every
// API call would 401.
watch(
  unlocked,
  (isUnlocked) => {
    if (isUnlocked) loadEntries();
  },
  { immediate: true },
);
</script>

<template>
  <div class="app-shell">
    <AppSidebar v-if="showList" />
    <main v-if="showMain" class="main-area">
      <BackBar v-if="showBack" />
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
