import { DateTime } from "luxon";
import { ref } from "vue";

// Module-level singleton: PhoneLayout keeps it current, the calendar reads it.
// The last day a day tab showed (`YYYY-MM-DD`), today before any.
const shownDate = ref(DateTime.now().toISODate());

export function useShownDate() {
  return { shownDate };
}
