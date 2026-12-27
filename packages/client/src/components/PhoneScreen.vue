<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from "vue";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  type NavigationGuard,
  type RouteLocationNormalized,
} from "vue-router";

// A screen's scroller. Keeps its place while another screen is open over it.
const props = withDefaults(
  defineProps<{
    /** Whether the content shows: the kept place is put back once it does. */
    ready?: boolean;
  }>(),
  { ready: true },
);

const scroller = useTemplateRef("scroller");

const route = useRoute();
// The router's number for this screen's history entry.
const position: unknown = window.history.state?.position;
const kept = window.history.state?.keptScroll as
  { path: string; top: number } | undefined;
let restored = false;

function restore() {
  if (restored || !props.ready || !scroller.value) return;

  restored = true;
  if (kept?.path === route.fullPath) scroller.value.scrollTop = kept.top;
}

onMounted(restore);
watch(() => props.ready, restore, { flush: "post" });

// What one screen opens of another says `from`; a tab tap doesn't.
const opensOver = (to: RouteLocationNormalized): boolean => {
  return (
    to.query.from !== undefined ||
    to.name === "phone-settings" ||
    to.name === "phone-set" ||
    to.name === "phone-notification" ||
    to.name === "phone-note"
  );
};

// The router restores no scroll inside the layout: kept on the history entry.
const keep: NavigationGuard = (to, from) => {
  // On Back the entry is already the next screen's.
  if (!opensOver(to) || window.history.state?.position !== position) return;

  const keptScroll = {
    path: from.fullPath,
    top: scroller.value?.scrollTop ?? 0,
  };
  window.history.replaceState({ ...window.history.state, keptScroll }, "");
};
onBeforeRouteLeave(keep);
onBeforeRouteUpdate(keep);

defineExpose({ scroller });
</script>

<template>
  <div ref="scroller" class="phone-screen">
    <slot />
  </div>
</template>

<style scoped lang="scss">
.phone-screen {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 0.75rem 1.5rem;
  line-height: 1.4;
}
</style>
