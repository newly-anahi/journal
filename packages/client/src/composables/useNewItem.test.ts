// What a switch of kind loses is gone without a word.
import { describe, expect, it } from "vitest";
import { computed, effectScope, nextTick, reactive, type Ref, ref } from "vue";

import { type NewItem, type NewKind, useNewItem } from "./useNewItem";

const newItem = () =>
  reactive<NewItem>({
    name: "",
    day: "2026-12-30",
    isTimed: true,
    time: "13:00",
    end: "14:00",
    extraDays: 0,
  });

// One kind's form on screen, until closed.
const open = <T extends Record<string, unknown>>(
  item: NewItem,
  kind: NewKind,
  starts: T,
) => {
  const scope = effectScope();

  return scope.run(() => {
    const fields = Object.fromEntries(
      Object.entries(starts).map(([key, value]) => [key, ref(value)]),
    ) as { [K in keyof T]: Ref<T[K]> };
    const initial = JSON.stringify(starts);
    const isChanged = computed(
      () =>
        JSON.stringify(
          Object.fromEntries(
            Object.entries(fields).map(([key, field]) => [key, field.value]),
          ),
        ) !== initial,
    );
    const asks = useNewItem(item, kind, isChanged, fields);

    return { fields, asks, close: () => scope.stop() };
  })!;
};

const event = () => ({
  name: "",
  location: "",
  description: "",
  before: 0 as number | null,
  unit: "never",
  every: "1",
  weekdays: [3],
});
const todo = () => ({
  name: "",
  location: "",
  description: "",
  before: 0 as number | null,
  unit: "never",
  every: "1",
  checklist: [] as { text: string; done: boolean }[],
  isUndated: false,
});
const notification = () => ({
  name: "",
  ringDays: [1, 2, 3, 4, 5, 6, 7],
  notifies: true,
  habitIds: [] as string[],
});

describe("useNewItem", () => {
  it("takes what two kinds both have along", async () => {
    const item = newItem();
    const first = open(item, "event", event());
    first.fields.name.value = "Dentist";
    first.fields.location.value = "Main St";
    first.fields.description.value = "Floss";
    first.fields.before.value = 10;
    first.fields.unit.value = "month";
    first.fields.every.value = "3";
    await nextTick();
    first.close();

    const second = open(item, "todo", todo());

    expect(second.fields.name.value).toBe("Dentist");
    expect(second.fields.location.value).toBe("Main St");
    expect(second.fields.description.value).toBe("Floss");
    expect(second.fields.before.value).toBe(10);
    expect(second.fields.unit.value).toBe("month");
    expect(second.fields.every.value).toBe("3");
  });

  it("shows again what another kind can't hold", async () => {
    const item = newItem();
    const list = open(item, "todo", todo());
    list.fields.checklist.value = [{ text: "Milk", done: false }];
    list.fields.isUndated.value = true;
    await nextTick();
    list.close();

    const rings = open(item, "notification", notification());
    rings.fields.habitIds.value = ["a"];
    await nextTick();
    rings.close();

    expect(open(item, "todo", todo()).fields).toMatchObject({
      checklist: { value: [{ text: "Milk", done: false }] },
      isUndated: { value: true },
    });
    expect(
      open(item, "notification", notification()).fields.habitIds.value,
    ).toEqual(["a"]);
  });

  it("asks before closing over what another kind holds", async () => {
    const item = newItem();
    const list = open(item, "todo", todo());
    expect(list.asks.value).toBe(false);
    list.fields.checklist.value = [{ text: "Milk", done: false }];
    await nextTick();
    list.close();

    expect(open(item, "event", event()).asks.value).toBe(true);
  });

  it("asks nothing after switches alone", async () => {
    const item = newItem();
    open(item, "event", event()).close();
    open(item, "notification", notification()).close();
    const last = open(item, "todo", todo());
    await nextTick();

    expect(last.asks.value).toBe(false);
  });

  it("turns a weekly repeat into a notification's days and back", async () => {
    const item = newItem();
    const first = open(item, "event", event());
    first.fields.unit.value = "week";
    await nextTick();
    first.close();

    // No day touched: the one it starts on.
    const rings = open(item, "notification", notification());
    expect(rings.fields.ringDays.value).toEqual([3]);
    rings.fields.ringDays.value = [1, 5];
    rings.fields.notifies.value = false;
    await nextTick();
    rings.close();

    expect(open(item, "event", event()).fields).toMatchObject({
      unit: { value: "week" },
      every: { value: "1" },
      weekdays: { value: [1, 5] },
      before: { value: null },
    });
  });

  it("keeps a repeat a notification can't hold", async () => {
    const item = newItem();
    const first = open(item, "event", event());
    first.fields.unit.value = "week";
    first.fields.every.value = "2";
    await nextTick();
    first.close();

    const rings = open(item, "notification", notification());
    expect(rings.fields.ringDays.value).toHaveLength(7);
    rings.close();

    expect(open(item, "event", event()).fields.every.value).toBe("2");
  });
});
