<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from "vue";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  type NavigationGuard,
  type RouteLocationNormalized,
} from "vue-router";

import { usePage } from "../composables/usePage";
import { keepPlace, placeOf, tabTaps, takePlace } from "../places";

// A screen's scroller. With a `place` it opens where that was left, however it
// is come to. Without, only Back from a screen opened over it does.
const props = withDefaults(
  defineProps<{
    /** Whether the content shows: the kept place is put back once it does. */
    ready?: boolean;
    /** Names what's shown, like a day or a list. */
    place?: string;
    /** Its owner scrolls it, a tab's tap included. */
    scrollsItself?: boolean;
  }>(),
  { ready: true, place: undefined },
);

const scroller = useTemplateRef("scroller");

const page = usePage();
watch(
  () => props.ready,
  (ready) => {
    if (ready) page.setIn();
  },
  { immediate: true },
);

const route = useRoute();
// The router's number for this screen's history entry.
const position: unknown = window.history.state?.position;
const entryPlace = (path: string) => `entry:${position} ${path}`;
let restored = false;

/** Puts the named place back, as after the screen was hidden. */
function putBack() {
  if (props.place === undefined || !scroller.value) return;

  scroller.value.scrollTop = placeOf(props.place);
}

// In the frame that shows the content, so nothing is seen to jump.
function restore() {
  if (restored || !props.ready || !scroller.value) return;

  restored = true;
  if (props.place !== undefined) return putBack();

  const top = takePlace(entryPlace(route.fullPath));
  if (top > 0) scroller.value.scrollTop = top;
}

onMounted(restore);
// Another place in the same scroller, like the next list.
watch(
  () => props.place,
  () => (restored = false),
);
watch([() => props.ready, () => props.place], restore, { flush: "post" });

// Only once put back: what shows before would overwrite it.
function onScroll() {
  if (!page.arrived.value) return;
  if (!restored || props.place === undefined || !scroller.value) return;

  keepPlace(props.place, scroller.value.scrollTop);
}

watch(tabTaps, () => {
  if (!props.scrollsItself && scroller.value) scroller.value.scrollTop = 0;
});

// What one screen opens of another says `from`; a tab tap doesn't.
const opensOver = (to: RouteLocationNormalized): boolean => {
  return (
    to.query.from !== undefined ||
    to.name === "phone-settings" ||
    to.name === "phone-set" ||
    to.name === "phone-note"
  );
};

// The router restores no scroll inside the layout.
const keep: NavigationGuard = (to, from) => {
  if (props.place !== undefined) return;
  // On Back the entry is already the next screen's.
  if (!opensOver(to) || window.history.state?.position !== position) return;

  keepPlace(entryPlace(from.fullPath), scroller.value?.scrollTop ?? 0);
};
onBeforeRouteLeave(keep);
onBeforeRouteUpdate(keep);

defineExpose({ scroller, putBack });
</script>

<template>
  <div ref="scroller" class="phone-screen" @scroll.passive="onScroll">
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
