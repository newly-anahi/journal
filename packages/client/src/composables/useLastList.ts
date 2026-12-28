import { usePersistedRef } from "@journal/ui-common";

import { LIST_PLACES } from "../listPlaces";

/** A list in Lists: the five places, and lessons, which share the notes'. */
export type ListName = (typeof LIST_PLACES)[number]["value"] | "lessons";

const isListName = (value: string): value is ListName => {
  const isPlace = LIST_PLACES.some((place) => place.value === value);
  return isPlace || value === "lessons";
};

// Module-level singleton: the tab opens what the screen showed.
const lastList = usePersistedRef<ListName>("journal-list", "todos", isListName);

/** The list used last, kept on this phone. */
export function useLastList() {
  return lastList;
}
