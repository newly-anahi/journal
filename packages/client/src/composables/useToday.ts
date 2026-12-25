import { DateTime } from "luxon";
import { onScopeDispose, ref } from "vue";

const CLOCK_MS = 60_000;

/** Today's date, read again each minute and when the page turns visible. */
export function useToday() {
  const today = ref(DateTime.now().toISODate());
  const read = () => {
    today.value = DateTime.now().toISODate();
  };

  const timer = setInterval(read, CLOCK_MS);
  document.addEventListener("visibilitychange", read);
  onScopeDispose(() => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", read);
  });

  return today;
}
