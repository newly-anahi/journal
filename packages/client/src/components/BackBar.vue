<script setup lang="ts">
import { Button, Icon } from "@journal/ui-common";
import { ChevronLeft } from "lucide-vue-next";
import { useRouter } from "vue-router";

const router = useRouter();

// Goes back when the list is the previous screen, so the system back gesture
// doesn't land on the entry just left; a direct load has no history to use.
function backToList() {
  if (window.history.state?.back === "/") {
    router.back();
  } else {
    router.push("/");
  }
}
</script>

<template>
  <nav class="back-bar">
    <Button @click="backToList">
      <Icon :icon="ChevronLeft" />
      Entries
    </Button>
  </nav>
</template>

<style scoped lang="scss">
.back-bar {
  flex-shrink: 0;
  padding: 0.5rem 1rem;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
</style>
