import { usePersistedRef } from "@journal/ui-common";
import { ref } from "vue";

export type CalendarView = "1" | "3" | "month";

const isCalendarView = (value: string): value is CalendarView => {
  return value === "1" || value === "3" || value === "month";
};

// Module-level singleton: the tab and both calendar screens share it.
const view = usePersistedRef<CalendarView>(
  "journal-calendar-view",
  "3",
  isCalendarView,
);
// Taps on the Calendar tab while on its columns.
const retaps = ref(0);
// The columns' left day while they show, before the address has it.
const leftDay = ref<string | null>(null);

/** The calendar view used last, and the tab's taps on the columns. */
export function useCalendarView() {
  const retap = () => {
    retaps.value += 1;
  };

  return { view, retaps, retap, leftDay };
}
