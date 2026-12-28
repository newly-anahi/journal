import { computed, shallowReactive, watch } from "vue";

import { useArrived } from "./usePage";

/**
 * The rows `list` gives, where `kept` holds the ids of those shown before while
 * `keeps`: a screen that must hold on to a row, so an untick can be undone.
 * Leaving its page lets go of them.
 */
export function useKeptRows<T>(
  keeps: boolean,
  list: (kept: ReadonlySet<string>) => T[],
  idOf: (row: T) => string,
) {
  const kept = shallowReactive(new Set<string>());
  const rows = computed(() => list(kept));

  const arrived = useArrived();
  watch(
    [rows, arrived],
    ([now, isHere]) => {
      if (!isHere) return kept.clear();
      if (keeps) now.forEach((row) => kept.add(idOf(row)));
    },
    { immediate: true },
  );

  return rows;
}
