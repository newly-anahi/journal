import { computed, watch, type Ref } from "vue";

import { useLoad } from "./useLoad";

/** Loads a section's list. `settle` is called once it's in or failed. */
export function useSectionLoad(
  loaded: Ref<boolean>,
  run: () => Promise<unknown>,
  settle: () => void,
) {
  const { error, load } = useLoad();
  const retry = () => load(run);
  if (!loaded.value) retry();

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
