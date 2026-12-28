import { computed, watch, type Ref } from "vue";

import { useLoad } from "./useLoad";
import { useWhenArrived } from "./usePage";

/**
 * Loads a section's list, on a page standing by once it arrives. `settle` is
 * called once it's in or failed.
 */
export function useSectionLoad(
  loaded: Ref<boolean>,
  run: () => Promise<unknown>,
  settle: () => void,
) {
  const { error, load } = useLoad();
  const retry = () => load(run);
  const whenArrived = useWhenArrived();
  // A page standing by asks for nothing more.
  if (!loaded.value) whenArrived(retry);

  const failure = computed(() => (loaded.value ? null : error.value));

  watch(
    () => loaded.value || failure.value !== null,
    (isSettled) => {
      if (isSettled) settle();
    },
    { immediate: true },
  );

  return { failure, retry };
}
