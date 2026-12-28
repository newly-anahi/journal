import { computed, type Ref, watch } from "vue";

import type { JournalEvent } from "../api";
import type { ChecklistItem } from "../checklist";
import { weekdayOf } from "../journalEvents";
import { ALL_DAYS } from "../notifications";

export type NewKind = "event" | "todo" | "notification";

export type RepeatUnit = NonNullable<JournalEvent["repeat"]>["unit"] | "never";

// Named for what's shared. A kind holds those it has a field for.
type Values = {
  name: string;
  day: string;
  /** False for all day, or a todo with no time. */
  isTimed: boolean;
  time: string;
  end: string;
  /** From an all-day event's first day to its last. */
  extraDays: number;
  location: string;
  description: string;
  /** Minutes before the start, null for no ring. */
  before: number | null;
  unit: RepeatUnit;
  /** As typed. */
  every: string;
  /** Of a weekly repeat. */
  weekdays: number[];
  countFrom: "fixed" | "done";
  isUndated: boolean;
  checklist: ChecklistItem[];
  isInCalendar: boolean;
  todos: boolean;
  habitIds: string[];
};

/**
 * What a new thing holds, whatever its kind, until the dialog closes. A value
 * left out is each form's own to start with.
 */
export type NewItem = Partial<Values> &
  Pick<Values, "name" | "day" | "isTimed" | "time" | "end" | "extraDays"> & {
    /** Whether each kind's form differed from how it starts. */
    changed?: Partial<Record<NewKind, boolean>>;
  };

// A notification says these its own way.
type Fields = Values & { ringDays: number[]; notifies: boolean };

// Its weekdays, when the repeat is one a notification can hold.
const ringDaysOf = (item: NewItem): number[] | undefined => {
  if (item.every !== undefined && item.every.trim() !== "1") return undefined;
  if (item.unit === "day") return ALL_DAYS;
  if (item.unit !== "week") return undefined;

  return item.weekdays ?? [weekdayOf(item.day)];
};

const read = (item: NewItem, key: keyof Fields) => {
  if (key === "ringDays") return ringDaysOf(item);
  if (key !== "notifies") return item[key];

  return item.before === undefined ? undefined : item.before !== null;
};

const write = (item: NewItem, key: keyof Fields, value: unknown) => {
  if (key === "ringDays") {
    const days = value as number[];
    if (days.length === 0) return;

    const unit = days.length === 7 ? "day" : "week";
    Object.assign(item, { unit, every: "1", weekdays: days });
  } else if (key === "notifies") {
    item.before = value ? (item.before ?? 0) : null;
  } else {
    // A day or time left empty keeps the one before. A name may be.
    const isKept = key === "day" || key === "time" || key === "end";
    if ((isKept && value === "") || Number.isNaN(value)) return;

    Object.assign(item, { [key]: value });
    // A time picked on a form means the thing has one.
    if (key === "time") item.isTimed = true;
  }
};

/**
 * Puts what `item` holds into a kind's fields, in the order given, and keeps
 * `item` as they change. Gives whether closing would lose anything typed, under
 * this kind or another. Without an item, that's `isChanged`.
 */
export function useNewItem(
  item: NewItem | undefined,
  kind: NewKind,
  isChanged: Ref<boolean>,
  fields: { [K in keyof Fields]?: Ref<Fields[K]> },
): Ref<boolean> {
  if (item === undefined) return isChanged;

  Object.entries(fields).forEach(([name, field]) => {
    const key = name as keyof Fields;
    const held = read(item, key);
    if (held !== undefined) (field as Ref<unknown>).value = held;

    watch(field as Ref<unknown>, (value) => write(item, key, value));
  });

  watch(
    isChanged,
    (changed) => (item.changed = { ...item.changed, [kind]: changed }),
    { immediate: true },
  );

  return computed(() => {
    const others = Object.entries(item.changed ?? {});

    return (
      isChanged.value ||
      others.some(([other, changed]) => other !== kind && changed)
    );
  });
}
