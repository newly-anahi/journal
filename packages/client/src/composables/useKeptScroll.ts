import { onMounted, type ShallowRef } from "vue";
import { onBeforeRouteLeave } from "vue-router";

/** Keeps a page's scroll while a day or Settings is open over it. */
export function useKeptScroll(
  scroller: Readonly<ShallowRef<HTMLElement | null>>,
) {
  // The router restores no scroll inside the layout: kept on the history entry.
  onBeforeRouteLeave((to) => {
    // A day opened from a tab says which; a tab tap doesn't.
    const opensOver =
      to.query.from !== undefined || to.name === "phone-settings";
    // Cleared else: a tab tap copies this entry's state to the next tab.
    const keptScroll = opensOver ? scroller.value?.scrollTop : undefined;
    window.history.replaceState({ ...window.history.state, keptScroll }, "");
  });

  onMounted(() => {
    const kept: unknown = window.history.state?.keptScroll;
    if (scroller.value && typeof kept === "number") {
      scroller.value.scrollTop = kept;
    }
  });
}
