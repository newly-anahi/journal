import { computed } from "vue";
import { useRoute } from "vue-router";

/** The `:id` of the current route, `undefined` on a route without one. */
export function useEntryIdParam() {
  const route = useRoute();

  // A param is a string, or a string[] on a repeated segment; this app has none.
  return computed(() => [route.params.id].flat().at(0));
}
