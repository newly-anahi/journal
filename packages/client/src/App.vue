<script setup lang="ts">
import { watch } from "vue";

import AppSidebar from "./components/AppSidebar.vue";
import { useAuth } from "./composables/useAuth";
import { useEntries } from "./composables/useEntries";

const { unlocked } = useAuth();
const { loadEntries } = useEntries();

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
    <AppSidebar v-if="unlocked" />
    <main class="main-area">
      <RouterView />
    </main>
  </div>
</template>

<style scoped lang="scss">
.app-shell {
  display: flex;
  height: 100vh;
}
.main-area {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
