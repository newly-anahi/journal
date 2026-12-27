// The scrolling of a native scroll-snap row, one slide the row's width each.
import { onBeforeUnmount, type Ref } from "vue";

// Browsers without `scrollend` get a timeout after the last scroll event.
const SETTLE_FALLBACK_MS = 150;

/** The slide a scroll position has settled on: the nearest one, since scroll-snap can leave a sub-pixel remainder. */
export const slideIndexAt = (
  scrollLeft: number,
  slideWidth: number,
  total: number,
): number => {
  if (slideWidth <= 0) return 0;

  const nearest = Math.round(scrollLeft / slideWidth);
  return Math.max(0, Math.min(nearest, total - 1));
};

/**
 * `onSettle` gets the slide each scroll ends on. The row's `scroll` and
 * `scrollend` events go to `onScroll` and `settle`.
 */
export function useSnapRow(
  row: Readonly<Ref<HTMLElement | null>>,
  total: Readonly<Ref<number>>,
  onSettle: (slide: number) => void,
) {
  const hasScrollEnd = "onscrollend" in window;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  function shownSlide(): number {
    const element = row.value;
    if (!element) return 0;

    const { scrollLeft, clientWidth } = element;
    return slideIndexAt(scrollLeft, clientWidth, total.value);
  }

  function scrollToSlide(slide: number, behavior: "instant" | "smooth") {
    const element = row.value;
    if (!element) return;

    element.scrollTo({ left: slide * element.clientWidth, behavior });
  }

  function settle() {
    clearTimeout(settleTimer);

    onSettle(shownSlide());
  }

  function onScroll() {
    if (hasScrollEnd) return;

    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, SETTLE_FALLBACK_MS);
  }

  onBeforeUnmount(() => clearTimeout(settleTimer));

  return { shownSlide, scrollToSlide, settle, onScroll };
}
