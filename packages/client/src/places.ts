// How far down each screen was left, in memory alone.
import { DateTime } from "luxon";
import { ref } from "vue";

import { onForget } from "./memory";

const places = new Map<string, number>();
// The date they were kept on: a new one forgets them.
let keptOn = "";

/** Counts the taps on a tab, each starting over at the top. */
export const tabTaps = ref(0);

const dropOld = () => {
  const today = DateTime.now().toISODate();
  if (today !== keptOn) places.clear();
  keptOn = today;
};

export const keepPlace = (key: string, top: number): void => {
  dropOld();
  places.set(key, top);
};

/** Where `key` was left, 0 for the top. */
export const placeOf = (key: string): number => {
  dropOld();
  return places.get(key) ?? 0;
};

/** As `placeOf`, once: the place is forgotten. */
export const takePlace = (key: string): number => {
  const top = placeOf(key);
  places.delete(key);
  return top;
};

const forgetPlaces = () => places.clear();
onForget(forgetPlaces);

/** A tap on a tab: every place is forgotten. */
export const startOver = (): void => {
  forgetPlaces();
  tabTaps.value += 1;
};
