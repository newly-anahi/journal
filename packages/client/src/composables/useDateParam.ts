import { computed } from "vue";
import { useRoute } from "vue-router";

/** The `:date` (`YYYY-MM-DD`) of the current route, `""` on a route without one. */
export function useDateParam() {
  const route = useRoute();

  // A param is a string, or a string[] on a repeated segment; this app has none.
  return computed(() => [route.params.date].flat().at(0) ?? "");
}
