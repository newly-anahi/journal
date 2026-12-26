<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from "vue";
import { onBeforeRouteLeave } from "vue-router";

// A screen's scroller. Keeps its place while another screen is open over it.
const props = withDefaults(
  defineProps<{
    /** Whether the content shows: the kept place is put back once it does. */
    ready?: boolean;
  }>(),
  { ready: true },
);

const scroller = useTemplateRef("scroller");

const kept: unknown = window.history.state?.keptScroll;
let restored = false;

function restore() {
  if (restored || !props.ready || !scroller.value) return;

  restored = true;
  if (typeof kept === "number") scroller.value.scrollTop = kept;
}

onMounted(restore);
watch(() => props.ready, restore, { flush: "post" });

// The router restores no scroll inside the layout: kept on the history entry.
onBeforeRouteLeave((to) => {
  // What one screen opens of another says `from`; a tab tap doesn't.
  const opensOver =
    to.query.from !== undefined ||
    to.name === "phone-settings" ||
    to.name === "phone-set";
  // Cleared else: a tab tap copies this entry's state to the next tab.
  const keptScroll = opensOver ? scroller.value?.scrollTop : undefined;
  window.history.replaceState({ ...window.history.state, keptScroll }, "");
});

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
