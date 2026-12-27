import { DateTime } from "luxon";
import { onScopeDispose, shallowRef } from "vue";

const CLOCK_MS = 60_000;

// One reading, so the date and the time never disagree at midnight.
const readNow = () => {
  const now = DateTime.now();

  return { date: now.toISODate(), minutes: now.hour * 60 + now.minute };
};

/**
 * Today's date and the minutes gone of it, read again each minute and when the
 * page turns visible.
 */
export function useNow() {
  const now = shallowRef(readNow());
  const read = () => {
    now.value = readNow();
  };

  const timer = setInterval(read, CLOCK_MS);
  document.addEventListener("visibilitychange", read);
  onScopeDispose(() => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", read);
  });

  return now;
}
