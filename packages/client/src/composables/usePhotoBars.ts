import { computed, onScopeDispose, ref, type Ref, watch } from "vue";

type Bar = Readonly<Ref<HTMLElement | null>>;

/**
 * The bars over the open photo: `room` is the taller one's height, to be left
 * clear above and below a whole photo. Zoomed, they're gone, and `room` holds.
 */
export function usePhotoBars(bars: Bar[], isZoomed: Readonly<Ref<boolean>>) {
  const room = ref(0);
  /** For each bar's element. */
  const barProps = computed(() => ({ inert: isZoomed.value }));

  const measure = () => {
    // Nothing moves under the fingers.
    if (isZoomed.value) return;

    const heights = bars.map((bar) => bar.value?.offsetHeight ?? 0);
    room.value = Math.max(0, ...heights);
  };

  let resizes: ResizeObserver | undefined;
  watch(
    () => bars.map((bar) => bar.value),
    (elements) => {
      resizes?.disconnect();
      resizes = new ResizeObserver(measure);
      elements.forEach((element) => {
        if (element) resizes!.observe(element, { box: "border-box" });
      });
      measure();
    },
    { immediate: true, flush: "post" },
  );
  watch(isZoomed, measure, { flush: "post" });
  onScopeDispose(() => resizes?.disconnect());

  return { room, barProps };
}
